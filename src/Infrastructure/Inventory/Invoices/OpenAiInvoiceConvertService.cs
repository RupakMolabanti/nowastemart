using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.Extensions.Logging;
using Supermarket.Application.Inventory.Interfaces;
using Supermarket.Infrastructure.AI;

namespace Supermarket.Infrastructure.Inventory.Invoices;

public sealed class OpenAiInvoiceConvertService : IInvoiceAiConvertService
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNameCaseInsensitive = true,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull
    };

    private readonly HttpClient _http;
    private readonly AiProviderOptions _ai;
    private readonly ILogger<OpenAiInvoiceConvertService> _logger;

    public OpenAiInvoiceConvertService(
        HttpClient http,
        AiProviderOptions ai,
        ILogger<OpenAiInvoiceConvertService> logger)
    {
        _http = http;
        _ai = ai;
        _logger = logger;
    }

    public bool IsConfigured => !string.IsNullOrWhiteSpace(_ai.OpenAiApiKey);

    public async Task<InvoiceParseRawResult> ConvertAsync(
        string documentText,
        string? tablesJson,
        string? supplierName,
        string? ownerPrompt,
        CancellationToken cancellationToken = default)
    {
        if (!IsConfigured)
            throw new InvalidOperationException("OpenAI is not configured. Set Ai:OpenAiApiKey.");

        var trimmedText = (documentText ?? string.Empty).Trim();
        if (trimmedText.Length == 0 && string.IsNullOrWhiteSpace(tablesJson))
            throw new InvalidOperationException("No invoice text was available for AI conversion.");

        // Cap payload size to keep cost predictable.
        if (trimmedText.Length > 60_000)
            trimmedText = trimmedText[..60_000] + "\n…[truncated]";

        var chunks = InvoiceTextChunker.Split(trimmedText);
        if (chunks.Count > 1)
            return await ConvertChunksAsync(chunks, supplierName, ownerPrompt, cancellationToken);

        return await ConvertChunkAsync(trimmedText, tablesJson, supplierName, ownerPrompt, cancellationToken);
    }

    private async Task<InvoiceParseRawResult> ConvertChunksAsync(
        IReadOnlyList<string> chunks,
        string? supplierName,
        string? ownerPrompt,
        CancellationToken cancellationToken)
    {
        var converted = new InvoiceParseRawResult?[chunks.Count];
        using var gate = new SemaphoreSlim(3);
        var tasks = chunks.Select(async (chunk, index) =>
        {
            await gate.WaitAsync(cancellationToken);
            try
            {
                converted[index] = await ConvertChunkWithRetryAsync(chunk, supplierName, ownerPrompt, cancellationToken);
            }
            finally
            {
                gate.Release();
            }
        });
        await Task.WhenAll(tasks);

        var lines = new List<InvoiceParseRawLine>();
        var warnings = new List<string>();
        string? supplierHint = null;
        string? invoiceNumber = null;
        string? invoiceDate = null;
        foreach (var part in converted)
        {
            if (part is null)
                continue;
            lines.AddRange(part.Lines);
            warnings.AddRange(part.Warnings);
            supplierHint ??= string.IsNullOrWhiteSpace(part.SupplierHint) ? null : part.SupplierHint;
            invoiceNumber ??= part.InvoiceNumber;
            invoiceDate ??= part.InvoiceDate;
        }

        if (lines.Count == 0)
            throw new InvalidOperationException("AI found no receivable product lines on this invoice.");

        warnings.Insert(0, $"Read {chunks.Count} invoice sections so every page is included.");
        return new InvoiceParseRawResult(
            SupplierHint: supplierHint ?? supplierName?.Trim() ?? "",
            InvoiceNumber: invoiceNumber,
            InvoiceDate: invoiceDate,
            Lines: lines,
            Warnings: warnings.Distinct(StringComparer.OrdinalIgnoreCase).ToList());
    }

    private async Task<InvoiceParseRawResult> ConvertChunkWithRetryAsync(
        string chunk,
        string? supplierName,
        string? ownerPrompt,
        CancellationToken cancellationToken)
    {
        var result = await ConvertChunkAsync(chunk, tablesJson: null, supplierName, ownerPrompt, cancellationToken);
        var expected = InvoiceTextChunker.CountProductRows(chunk);
        if (expected < 6 || result.Lines.Count >= expected - 1)
            return result;

        var halves = SplitChunk(chunk);
        if (halves.Count < 2)
            return result;

        _logger.LogWarning(
            "Invoice section returned {Returned} lines for {Expected} product rows. Reading it in smaller parts.",
            result.Lines.Count,
            expected);

        var lines = new List<InvoiceParseRawLine>();
        var warnings = result.Warnings.ToList();
        foreach (var half in halves)
        {
            var part = await ConvertChunkAsync(half, tablesJson: null, supplierName, ownerPrompt, cancellationToken);
            lines.AddRange(part.Lines);
            warnings.AddRange(part.Warnings);
        }

        return result with { Lines = lines, Warnings = warnings };
    }

    private static List<string> SplitChunk(string chunk)
    {
        var rows = chunk.Replace("\r\n", "\n").Split('\n');
        var productIndexes = rows
            .Select((row, index) => (row, index))
            .Where(item => InvoiceTextChunker.IsProductRow(item.row))
            .Select(item => item.index)
            .ToList();
        if (productIndexes.Count < 4)
            return [];

        var midProduct = productIndexes[productIndexes.Count / 2];
        var first = string.Join('\n', rows.Take(midProduct)).Trim();
        var secondBody = string.Join('\n', rows.Skip(midProduct)).Trim();
        var header = string.Join('\n', rows.Take(productIndexes[0])).Trim();
        var second = header.Length == 0 ? secondBody : header + "\n" + secondBody;
        return [first, second];
    }

    private async Task<InvoiceParseRawResult> ConvertChunkAsync(
        string documentText,
        string? tablesJson,
        string? supplierName,
        string? ownerPrompt,
        CancellationToken cancellationToken)
    {
        var trimmedText = (documentText ?? string.Empty).Trim();
        var model = string.IsNullOrWhiteSpace(_ai.InvoiceModel) ? "gpt-6-luna" : _ai.InvoiceModel.Trim();
        var system = BuildSystemPrompt();
        var user = BuildUserPrompt(trimmedText, tablesJson, supplierName, ownerPrompt);

        object payload = model.StartsWith("gpt-6", StringComparison.OrdinalIgnoreCase)
            ? new
            {
                model,
                reasoning_effort = "none",
                max_completion_tokens = 16000,
                response_format = new { type = "json_object" },
                messages = new object[]
                {
                    new { role = "system", content = system },
                    new { role = "user", content = user }
                }
            }
            : new
            {
                model,
                temperature = 0.1,
                max_tokens = 16000,
                response_format = new { type = "json_object" },
                messages = new object[]
                {
                    new { role = "system", content = system },
                    new { role = "user", content = user }
                }
            };

        using var request = new HttpRequestMessage(HttpMethod.Post, "chat/completions");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _ai.OpenAiApiKey);
        request.Content = new StringContent(JsonSerializer.Serialize(payload, payload.GetType()), Encoding.UTF8, "application/json");

        using var response = await _http.SendAsync(request, cancellationToken);
        var body = await response.Content.ReadAsStringAsync(cancellationToken);
        if (!response.IsSuccessStatusCode)
        {
            _logger.LogWarning("OpenAI invoice convert failed ({Status}): {Body}", (int)response.StatusCode, Truncate(body, 500));
            throw new InvalidOperationException(
                $"AI invoice conversion failed ({(int)response.StatusCode}). Check Ai:OpenAiApiKey / model access.");
        }

        using var doc = JsonDocument.Parse(body);
        var content = doc.RootElement
            .GetProperty("choices")[0]
            .GetProperty("message")
            .GetProperty("content")
            .GetString();

        if (string.IsNullOrWhiteSpace(content))
            throw new InvalidOperationException("AI returned an empty invoice conversion.");

        MotherInvoice? mother;
        try
        {
            mother = JsonSerializer.Deserialize<MotherInvoice>(content, JsonOptions);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Failed to deserialize AI invoice JSON: {Content}", Truncate(content, 800));
            throw new InvalidOperationException("AI returned invoice JSON that could not be read. Try again.");
        }

        if (mother?.Lines is null || mother.Lines.Count == 0)
            throw new InvalidOperationException("AI found no receivable product lines on this invoice.");

        var lines = new List<InvoiceParseRawLine>();
        foreach (var line in mother.Lines)
        {
            var rawName = (line.RawName ?? line.CleanedName ?? "").Trim();
            var cleaned = (line.CleanedName ?? line.RawName ?? "").Trim();
            if (rawName.Length == 0 && cleaned.Length == 0)
                continue;

            var unitsPerCarton = Math.Max(1, line.UnitsPerCarton ?? 1);
            var cartons = Math.Max(0, line.CartonsReceived ?? line.CartonsOrdered ?? 0);
            var printedQty = line.PrintedQty ?? line.ShippedQty ?? (cartons > 0 ? cartons : null);
            var receivedUnits = line.ReceivedUnits ?? 0;
            if (receivedUnits <= 0 && cartons > 0)
                receivedUnits = checked(cartons * unitsPerCarton);
            if (receivedUnits <= 0 && printedQty is > 0)
                receivedUnits = (int)decimal.Round(printedQty.Value, 0, MidpointRounding.AwayFromZero);
            if (line.ShippedQty is 0)
            {
                lines.Add(new InvoiceParseRawLine(
                    RawName: rawName.Length > 0 ? rawName : cleaned,
                    CleanedName: cleaned.Length > 0 ? cleaned : rawName,
                    SupplierCode: string.IsNullOrWhiteSpace(line.SupplierCode) ? null : line.SupplierCode.Trim(),
                    UnitType: string.IsNullOrWhiteSpace(line.UnitType) ? "EACH" : line.UnitType.Trim(),
                    UnitsPerCarton: unitsPerCarton,
                    CartonsOrdered: Math.Max(0, line.CartonsOrdered ?? 0),
                    CartonsReceived: 0,
                    ReceivedUnits: 0,
                    CartonPrice: 0,
                    UnitCost: 0,
                    LineTotal: 0,
                    IsFree: false,
                    PrintedQuantity: printedQty,
                    PrintedUnitPrice: line.PrintedPrice ?? line.UnitCost,
                    PrintedLineTotal: line.PrintedAmount ?? line.LineTotal,
                    ShippedQuantity: 0));
                continue;
            }

            if (receivedUnits <= 0 && printedQty is not < 0)
                continue;

            var unitCost = line.PrintedPrice ?? line.UnitCost ?? 0m;
            var lineTotal = line.PrintedAmount ?? line.LineTotal ?? 0m;
            if (lineTotal <= 0 && unitCost > 0 && receivedUnits > 0)
                lineTotal = unitCost * receivedUnits;
            if (unitCost <= 0 && lineTotal > 0 && receivedUnits > 0)
                unitCost = decimal.Round(lineTotal / receivedUnits, 4);

            var isFree = lineTotal <= 0m && (line.IsFree == true || unitCost == 0m);
            DateOnly? expiry = null;
            if (!string.IsNullOrWhiteSpace(line.ExpiryDate) &&
                DateOnly.TryParse(line.ExpiryDate.Trim(), out var parsedExpiry))
            {
                expiry = parsedExpiry;
            }

            lines.Add(new InvoiceParseRawLine(
                RawName: rawName.Length > 0 ? rawName : cleaned,
                CleanedName: cleaned.Length > 0 ? cleaned : rawName,
                SupplierCode: string.IsNullOrWhiteSpace(line.SupplierCode) ? null : line.SupplierCode.Trim(),
                UnitType: string.IsNullOrWhiteSpace(line.UnitType) ? "EACH" : line.UnitType.Trim(),
                UnitsPerCarton: unitsPerCarton,
                CartonsOrdered: Math.Max(0, line.CartonsOrdered ?? cartons),
                CartonsReceived: cartons > 0 ? cartons : (unitsPerCarton > 1 ? Math.Max(1, receivedUnits / unitsPerCarton) : receivedUnits),
                ReceivedUnits: receivedUnits,
                CartonPrice: line.CartonPrice ?? (unitsPerCarton > 1 ? unitCost * unitsPerCarton : unitCost),
                UnitCost: isFree ? 0m : unitCost,
                LineTotal: isFree ? 0m : lineTotal,
                IsFree: isFree,
                TaxType: NormalizeTax(line.TaxType),
                TaxAmount: line.TaxAmount,
                ExpiryDate: expiry,
                Barcode: NormalizeBarcode(line.Barcode),
                PrintedQuantity: printedQty,
                PrintedUnitPrice: line.PrintedPrice ?? line.UnitCost,
                PrintedLineTotal: line.PrintedAmount ?? line.LineTotal,
                PackPrinted: line.PackPrinted == true || (line.UnitsPerCarton is > 1 && line.PackFromColumn == true),
                PrintedUnits: line.PrintedUnits,
                ShippedQuantity: line.ShippedQty));
        }

        if (lines.Count == 0)
            throw new InvalidOperationException("AI returned lines but none had a usable quantity.");

        var warnings = mother.Warnings?
            .Where(w => !string.IsNullOrWhiteSpace(w))
            .Select(w => w.Trim())
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList() ?? [];

        warnings.Insert(0, "Converted with AI — review qty, cost, and pack size before saving.");

        return new InvoiceParseRawResult(
            SupplierHint: string.IsNullOrWhiteSpace(mother.SupplierHint)
                ? (supplierName?.Trim() ?? "")
                : mother.SupplierHint.Trim(),
            InvoiceNumber: string.IsNullOrWhiteSpace(mother.InvoiceNumber) ? null : mother.InvoiceNumber.Trim(),
            InvoiceDate: string.IsNullOrWhiteSpace(mother.InvoiceDate) ? null : mother.InvoiceDate.Trim(),
            Lines: lines,
            Warnings: warnings);
    }

    private static string BuildSystemPrompt() =>
        """
        You convert supermarket supplier invoices into a fixed JSON mother format for restocking software.
        Use only the invoice text/tables and the owner's rules. Do not invent products.
        Return JSON only (no markdown) with this shape:
        {
          "supplierHint": "string",
          "invoiceNumber": "string or null",
          "invoiceDate": "string or null",
          "warnings": ["string"],
          "lines": [
            {
              "rawName": "exact invoice description",
              "cleanedName": "product name without pack size noise when possible",
              "supplierCode": "string or null",
              "barcode": "EAN/UPC digits or null",
              "unitType": "EACH or CTN or BOX or KG",
              "printedQty": 2,
              "printedCartons": 2,
              "printedUnits": 24,
              "shippedQty": 2,
              "printedPrice": 1.5,
              "printedAmount": 36,
              "unitsPerCarton": 12,
              "packPrinted": false,
              "cartonsOrdered": 2,
              "cartonsReceived": 2,
              "receivedUnits": 24,
              "cartonPrice": 0,
              "unitCost": 1.5,
              "lineTotal": 36,
              "isFree": false,
              "taxType": "Gst or GstFree or null",
              "taxAmount": null,
              "expiryDate": "yyyy-MM-dd or null"
            }
          ]
        }
        Rules:
        - Copy printed numbers exactly. printedQty is the shipped or received quantity when both ordered and shipped are printed. shippedQty is the shipped quantity when that column is printed. printedPrice is the unit price before discount when both are printed. printedAmount is the line Amount after any discount.
        - Return every product row on every page and every section. Do not stop after the first page or the first 20 lines.
        - If shipped quantity is 0, still return the row with shippedQty 0. The app skips lines that were not shipped.
        - A Free note printed under a line applies only to that line. A later line with a positive amount is not free.
        - When the invoice has both a Cartons column and a Units column, printedCartons is Cartons and printedUnits is Units. Units is the sellable quantity.
        - A discount percent or discounted price does not change the quantity. Do not drop units just because unit price times quantity differs from the discounted amount.
        - packPrinted is true only when a separate column states units per carton, pack, or pcs per box. Then unitsPerCarton is that printed pack size.
        - receivedUnits is your reading of sellable units. The app rechecks it against printedQty, printedUnits, printedPrice, printedAmount, and pack size.
        - If owner says qty is cartons and name contains pack size (e.g. "x 12 pc"), receivedUnits = cartons × pack.
        - Skip totals, GST summary, freight, discount-only rows, and credit or return rows, unless they are free stock lines.
        - Prefer invoice numbers as printed. Do not replace a printed quantity just because the product name contains "x 4" or a similar pack note.
        - expiryDate only when clearly printed on the invoice.
        - barcode only when an EAN, UPC, or GTIN is printed on that line. Digits only. Do not invent a barcode.
        """;

    private static string BuildUserPrompt(
        string documentText,
        string? tablesJson,
        string? supplierName,
        string? ownerPrompt)
    {
        var sb = new StringBuilder();
        sb.AppendLine($"Supplier selected in app: {(string.IsNullOrWhiteSpace(supplierName) ? "(none)" : supplierName.Trim())}");
        sb.AppendLine();
        sb.AppendLine("Owner reading rules:");
        sb.AppendLine(string.IsNullOrWhiteSpace(ownerPrompt)
            ? "(none — use best judgment from the invoice layout)"
            : ownerPrompt.Trim());
        sb.AppendLine();
        if (!string.IsNullOrWhiteSpace(tablesJson))
        {
            sb.AppendLine("OCR tables (JSON):");
            sb.AppendLine(tablesJson.Length > 40_000 ? tablesJson[..40_000] + "…[truncated]" : tablesJson);
            sb.AppendLine();
        }
        sb.AppendLine("Invoice text:");
        sb.AppendLine(documentText);
        return sb.ToString();
    }

    private static string? NormalizeTax(string? tax)
    {
        if (string.IsNullOrWhiteSpace(tax))
            return null;
        var n = tax.Trim().ToLowerInvariant().Replace(" ", "").Replace("_", "").Replace("-", "");
        if (n is "gst" or "taxable" or "tax")
            return "Gst";
        if (n.Contains("free") || n.Contains("exempt") || n is "gstfree")
            return "GstFree";
        if (tax.Equals("Gst", StringComparison.OrdinalIgnoreCase))
            return "Gst";
        if (tax.Equals("GstFree", StringComparison.OrdinalIgnoreCase))
            return "GstFree";
        return null;
    }

    private static string Truncate(string value, int max)
        => value.Length <= max ? value : value[..max] + "…";

    private sealed class MotherInvoice
    {
        public string? SupplierHint { get; set; }
        public string? InvoiceNumber { get; set; }
        public string? InvoiceDate { get; set; }
        public List<string>? Warnings { get; set; }
        public List<MotherLine>? Lines { get; set; }
    }

    private sealed class MotherLine
    {
        public string? RawName { get; set; }
        public string? CleanedName { get; set; }
        public string? SupplierCode { get; set; }
        public string? UnitType { get; set; }
        public decimal? PrintedQty { get; set; }
        public decimal? PrintedCartons { get; set; }
        public decimal? PrintedUnits { get; set; }
        public decimal? ShippedQty { get; set; }
        public decimal? PrintedPrice { get; set; }
        public decimal? PrintedAmount { get; set; }
        public int? UnitsPerCarton { get; set; }
        public bool? PackPrinted { get; set; }
        public bool? PackFromColumn { get; set; }
        public int? CartonsOrdered { get; set; }
        public int? CartonsReceived { get; set; }
        public int? ReceivedUnits { get; set; }
        public decimal? CartonPrice { get; set; }
        public decimal? UnitCost { get; set; }
        public decimal? LineTotal { get; set; }
        public bool? IsFree { get; set; }
        public string? TaxType { get; set; }
        public decimal? TaxAmount { get; set; }
        public string? ExpiryDate { get; set; }
        public string? Barcode { get; set; }
    }

    private static string? NormalizeBarcode(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw))
            return null;
        var digits = new string(raw.Where(char.IsDigit).ToArray());
        return digits.Length is >= 8 and <= 14 ? digits : null;
    }
}
