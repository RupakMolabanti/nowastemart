using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Supermarket.Application.Auth.Interfaces;
using Supermarket.Application.Common;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Application.Inventory;
using Supermarket.Application.Inventory.Interfaces;
using Supermarket.Application.Inventory.Models;
using Supermarket.Application.Suppliers.Interfaces;

namespace Supermarket.Infrastructure.Inventory.Invoices;

public sealed class InvoiceParseService : IInvoiceParseService
{
    private readonly IApplicationDbContext _db;
    private readonly IStoreScopeService _storeScope;
    private readonly IInvoiceLayoutOcrService _layoutOcr;
    private readonly IInvoiceAiConvertService _aiConvert;
    private readonly IStoreSupplierService _suppliers;
    private readonly IInvoiceUsageService _invoiceUsage;

    public InvoiceParseService(
        IApplicationDbContext db,
        IStoreScopeService storeScope,
        IInvoiceLayoutOcrService layoutOcr,
        IInvoiceAiConvertService aiConvert,
        IStoreSupplierService suppliers,
        IInvoiceUsageService invoiceUsage)
    {
        _db = db;
        _storeScope = storeScope;
        _layoutOcr = layoutOcr;
        _aiConvert = aiConvert;
        _suppliers = suppliers;
        _invoiceUsage = invoiceUsage;
    }

    public async Task<InvoiceParseResult> ParseAsync(
        Guid storeId,
        Stream pdfStream,
        string? fileName,
        string? supplierName,
        CancellationToken cancellationToken = default)
        => await ConvertInvoiceAsync(storeId, pdfStream, fileName, supplierName, cancellationToken);

    public async Task<InvoiceLayoutExtractResult> ExtractLayoutAsync(
        Guid storeId,
        Stream documentStream,
        string? fileName,
        string? supplierName = null,
        CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);

        if (!_layoutOcr.IsConfigured)
        {
            return new InvoiceLayoutExtractResult(
                OcrConfigured: false,
                FileName: fileName,
                RawTextPreview: null,
                Tables: Array.Empty<InvoiceLayoutTableDto>(),
                Warnings: ["Invoice image OCR is not configured. Set DocumentIntelligence:Endpoint and DocumentIntelligence:ApiKey."],
                SuggestedMapping: null);
        }

        var extension = Path.GetExtension(fileName ?? string.Empty).ToLowerInvariant();
        var allowed = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
        {
            ".pdf", ".jpg", ".jpeg", ".png", ".webp"
        };
        if (!string.IsNullOrEmpty(extension) && !allowed.Contains(extension))
            throw new InvalidOperationException("Supported formats: PDF, JPG, PNG, WEBP.");

        await using var buffer = new MemoryStream();
        await documentStream.CopyToAsync(buffer, cancellationToken);
        buffer.Position = 0;

        var ocr = await _layoutOcr.ExtractTablesAsync(buffer, fileName, cancellationToken);
        var tables = ocr.Tables
            .Select((t, i) => new InvoiceLayoutTableDto(i, t.RowCount, t.ColumnCount, t.Cells))
            .ToList();

        var previewSource = ocr.RawText ?? "";
        var preview = previewSource.Length <= 400
            ? previewSource
            : previewSource[..400] + "…";

        var warnings = new List<string>
        {
            tables.Count > 0
                ? "OCR extracted tables/text. Prefer AI convert (invoice/ai-convert) with your supplier reading rules."
                : "OCR found no table grid — AI convert will use raw text."
        };

        return new InvoiceLayoutExtractResult(
            OcrConfigured: true,
            FileName: fileName,
            RawTextPreview: string.IsNullOrWhiteSpace(preview) ? null : preview,
            Tables: tables,
            Warnings: warnings,
            SuggestedMapping: null,
            DetectedParserName: null,
            ParserLineCount: null);
    }

    public async Task<InvoiceParseResult> ApplyLayoutAsync(
        Guid storeId,
        InvoiceLayoutApplyRequest request,
        CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);
        throw new InvalidOperationException(
            "Column mapping is no longer used. Upload the invoice again — AI converts it using your supplier reading rules.");
    }

    public async Task<InvoiceParseResult> ConvertInvoiceAsync(
        Guid storeId,
        Stream documentStream,
        string? fileName,
        string? supplierName,
        CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);

        if (!_aiConvert.IsConfigured)
            throw new InvalidOperationException("AI invoice conversion is not configured. Set Ai:OpenAiApiKey.");

        if (documentStream is null || !documentStream.CanRead)
            throw new InvalidOperationException("Invoice file is required.");

        var extension = Path.GetExtension(fileName ?? string.Empty).ToLowerInvariant();
        var allowed = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
        {
            ".pdf", ".jpg", ".jpeg", ".png", ".webp", ""
        };
        if (!string.IsNullOrEmpty(extension) && !allowed.Contains(extension))
            throw new InvalidOperationException("Supported formats: PDF, JPG, PNG, WEBP.");

        // Check the monthly limit first. The credit is used only after a successful read.
        await _invoiceUsage.EnsureAvailableAsync(storeId, cancellationToken);

        await using var buffer = new MemoryStream();
        await documentStream.CopyToAsync(buffer, cancellationToken);
        buffer.Position = 0;

        string? ocrText = null;
        string? tablesJson = null;
        string? pdfText = null;

        if (extension.Equals(".pdf", StringComparison.OrdinalIgnoreCase) || string.IsNullOrEmpty(extension))
        {
            try
            {
                buffer.Position = 0;
                pdfText = PdfInvoiceTextExtractor.ExtractText(buffer);
            }
            catch
            {
                // Scanned PDFs may have no extractable text.
            }
        }

        // Text PDFs already contain the invoice lines. OCR is only needed for photos and scanned PDFs.
        if (!HasUsableInvoiceText(pdfText) && _layoutOcr.IsConfigured)
        {
            try
            {
                buffer.Position = 0;
                var ocr = await _layoutOcr.ExtractTablesAsync(buffer, fileName, cancellationToken);
                ocrText = ocr.RawText;
                if (ocr.Tables.Count > 0)
                {
                    tablesJson = JsonSerializer.Serialize(ocr.Tables.Select(t => new
                    {
                        t.RowCount,
                        t.ColumnCount,
                        t.Cells
                    }));
                }
            }
            catch
            {
                // Fall through to PDF text if OCR fails.
            }
        }

        // Prefer usable PDF text. A thin or empty PDF text layer should use OCR, not the leftover characters.
        var documentText = HasUsableInvoiceText(pdfText)
            ? pdfText!.Trim()
            : (!string.IsNullOrWhiteSpace(ocrText) ? ocrText.Trim() : (pdfText ?? string.Empty).Trim());
        if (string.IsNullOrWhiteSpace(documentText) && string.IsNullOrWhiteSpace(tablesJson))
        {
            if (!_layoutOcr.IsConfigured)
                throw new InvalidOperationException(
                    "Could not read this invoice. Configure DocumentIntelligence OCR for photos/scans, or upload a text PDF.");
            throw new InvalidOperationException(
                "Could not extract text from this invoice. Try a clearer photo or the original PDF.");
        }

        var ownerPrompt = await _suppliers.GetInvoiceReadPromptByNameAsync(storeId, supplierName, cancellationToken);
        var raw = await _aiConvert.ConvertAsync(
            documentText ?? string.Empty,
            tablesJson,
            supplierName,
            ownerPrompt,
            cancellationToken);

        raw = InvoiceQuantityResolver.Apply(raw, ownerPrompt);
        var result = await ToParseResultAsync(storeId, supplierName, "AI", raw, cancellationToken);
        await _invoiceUsage.TryConsumeAsync(storeId, cancellationToken);
        return result;
    }

    internal static bool HasUsableInvoiceText(string? text)
    {
        if (string.IsNullOrWhiteSpace(text))
            return false;

        var lines = text.Replace("\r\n", "\n")
            .Split('\n')
            .Select(line => line.Trim())
            .Where(line => line.Length > 0 && !IsPageMarker(line))
            .ToList();
        var body = string.Join('\n', lines);
        if (body.Length < 200 || lines.Count < 4)
            return false;

        return lines.Count(line => line.Any(char.IsLetter) && line.Any(char.IsDigit)) >= 3;
    }

    private static bool IsPageMarker(string line)
        => line.StartsWith("[[page ", StringComparison.OrdinalIgnoreCase) && line.EndsWith("]]", StringComparison.Ordinal);

    private async Task<InvoiceParseResult> ToParseResultAsync(
        Guid storeId,
        string? supplierName,
        string parserUsed,
        InvoiceParseRawResult raw,
        CancellationToken cancellationToken)
    {
        var catalog = await LoadCatalogAsync(storeId, cancellationToken);
        var supplierHint = string.IsNullOrWhiteSpace(supplierName)
            ? raw.SupplierHint
            : supplierName.Trim();
        var supplierCodes = await LoadSupplierCodesAsync(storeId, supplierHint, cancellationToken);
        var lines = new List<InvoiceParseLineDto>(raw.Lines.Count);

        foreach (var line in raw.Lines)
        {
            var match = InvoiceCatalogMatcher.Find(
                line.CleanedName,
                line.Barcode,
                line.SupplierCode,
                catalog,
                supplierCodes);
            lines.Add(ToDto(line, match));
        }

        return new InvoiceParseResult(
            SupplierHint: supplierHint,
            InvoiceNumber: raw.InvoiceNumber,
            InvoiceDate: raw.InvoiceDate,
            ParserUsed: parserUsed,
            Lines: lines,
            Warnings: raw.Warnings);
    }

    private async Task<List<InvoiceCatalogMatcher.CatalogProduct>> LoadCatalogAsync(Guid storeId, CancellationToken cancellationToken)
    {
        var rows = await _db.Products.AsNoTracking()
            .Where(p => p.StoreId == storeId && p.IsActive)
            .Select(p => new
            {
                p.Id,
                p.Name,
                p.Barcode,
                p.StockCode,
                p.Sku,
                p.Category,
                p.UnitPrice,
                StockOnHand = p.InventoryItems.Sum(i => i.Quantity - i.ReservedQuantity)
            })
            .ToListAsync(cancellationToken);

        return rows
            .Select(p => new InvoiceCatalogMatcher.CatalogProduct(
                p.Id,
                p.Name,
                ProductNameNormalizer.Normalize(p.Name),
                p.Barcode,
                p.StockCode,
                p.Sku,
                p.Category,
                p.UnitPrice,
                p.StockOnHand))
            .ToList();
    }

    private async Task<Dictionary<string, Guid>> LoadSupplierCodesAsync(
        Guid storeId,
        string? supplierName,
        CancellationToken cancellationToken)
    {
        var key = (supplierName ?? string.Empty).Trim().ToLowerInvariant();
        if (key.Length == 0)
            return new Dictionary<string, Guid>(StringComparer.OrdinalIgnoreCase);

        var rows = await _db.SupplierProductCodes.AsNoTracking()
            .Where(m => m.StoreId == storeId && m.SupplierName == key)
            .Select(m => new { m.SupplierCode, m.ProductId })
            .ToListAsync(cancellationToken);

        return rows
            .GroupBy(m => m.SupplierCode, StringComparer.OrdinalIgnoreCase)
            .ToDictionary(g => g.Key, g => g.First().ProductId, StringComparer.OrdinalIgnoreCase);
    }

    private static InvoiceParseLineDto ToDto(InvoiceParseRawLine line, InvoiceCatalogMatcher.Match match)
    {
        var confident = match.Status == "exact" ? match.Product : null;
        var suggested = match.Status == "possible_match" ? match.Product : null;
        return new InvoiceParseLineDto(
            RawName: line.RawName,
            CleanedName: line.CleanedName,
            SupplierCode: line.SupplierCode,
            UnitType: line.UnitType,
            UnitsPerCarton: line.UnitsPerCarton,
            CartonsOrdered: line.CartonsOrdered,
            CartonsReceived: line.CartonsReceived,
            ReceivedUnits: line.ReceivedUnits,
            CartonPrice: line.CartonPrice,
            UnitCost: line.UnitCost,
            LineTotal: line.LineTotal,
            IsFree: line.IsFree,
            MatchStatus: match.Status,
            MatchedProductId: confident?.Id,
            MatchedProductName: confident?.Name,
            MatchedBarcode: confident?.Barcode,
            MatchedStockCode: confident?.StockCode,
            MatchedSku: confident?.Sku,
            MatchedCategory: confident?.Category,
            MatchedUnitPrice: confident?.UnitPrice,
            MatchedStockOnHand: confident?.StockOnHand,
            TaxType: line.TaxType,
            TaxAmount: line.TaxAmount,
            ExpiryDate: line.ExpiryDate,
            Barcode: line.Barcode,
            SuggestedProductId: suggested?.Id,
            SuggestedProductName: suggested?.Name,
            SuggestedBarcode: suggested?.Barcode,
            SuggestedStockCode: suggested?.StockCode,
            SuggestedSku: suggested?.Sku,
            SuggestedCategory: suggested?.Category,
            SuggestedUnitPrice: suggested?.UnitPrice,
            SuggestedStockOnHand: suggested?.StockOnHand,
            PrintedQuantity: line.PrintedQuantity,
            QuantityReason: line.QuantityReason,
            NeedsReview: line.NeedsReview);
    }
}
