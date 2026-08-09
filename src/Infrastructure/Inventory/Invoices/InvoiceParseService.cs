using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Supermarket.Application.Auth.Interfaces;
using Supermarket.Application.Common;
using Supermarket.Application.Common.Interfaces;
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

        // Consume a monthly credit before OCR/AI spend.
        await _invoiceUsage.TryConsumeAsync(storeId, cancellationToken);

        await using var buffer = new MemoryStream();
        await documentStream.CopyToAsync(buffer, cancellationToken);
        buffer.Position = 0;

        string? ocrText = null;
        string? tablesJson = null;
        string? pdfText = null;

        if (_layoutOcr.IsConfigured)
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

        var documentText = JoinTexts(pdfText, ocrText);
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

        return await ToParseResultAsync(storeId, supplierName, "AI", raw, cancellationToken);
    }

    private static string JoinTexts(string? pdfText, string? ocrText)
    {
        var parts = new List<string>();
        if (!string.IsNullOrWhiteSpace(pdfText))
            parts.Add(pdfText.Trim());
        if (!string.IsNullOrWhiteSpace(ocrText) &&
            !string.Equals(pdfText?.Trim(), ocrText.Trim(), StringComparison.Ordinal))
        {
            parts.Add(ocrText.Trim());
        }

        return string.Join("\n\n---\n\n", parts);
    }

    private async Task<InvoiceParseResult> ToParseResultAsync(
        Guid storeId,
        string? supplierName,
        string parserUsed,
        InvoiceParseRawResult raw,
        CancellationToken cancellationToken)
    {
        var catalog = await LoadCatalogAsync(storeId, cancellationToken);
        var lines = new List<InvoiceParseLineDto>(raw.Lines.Count);

        foreach (var line in raw.Lines)
        {
            var match = MatchCatalog(line.CleanedName, catalog);
            lines.Add(ToDto(line, match.Product, match.IsExact));
        }

        var supplierHint = string.IsNullOrWhiteSpace(supplierName)
            ? raw.SupplierHint
            : supplierName.Trim();

        return new InvoiceParseResult(
            SupplierHint: supplierHint,
            InvoiceNumber: raw.InvoiceNumber,
            InvoiceDate: raw.InvoiceDate,
            ParserUsed: parserUsed,
            Lines: lines,
            Warnings: raw.Warnings);
    }

    private async Task<List<CatalogCandidate>> LoadCatalogAsync(Guid storeId, CancellationToken cancellationToken)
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
            .Select(p => new CatalogCandidate(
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

    private static CatalogMatchResult MatchCatalog(string cleanedName, IReadOnlyList<CatalogCandidate> catalog)
    {
        var normalized = ProductNameNormalizer.Normalize(cleanedName);
        if (normalized.Length == 0 || catalog.Count == 0)
            return CatalogMatchResult.None;

        var exact = catalog.FirstOrDefault(p => p.NormalizedName == normalized);
        if (exact is not null)
            return new CatalogMatchResult(exact, IsExact: true);

        var tokens = TokenizeName(cleanedName);
        if (tokens.Count == 0)
            return CatalogMatchResult.None;

        var minScore = Math.Min(2, tokens.Count);
        var best = catalog
            .Select(p => new { Product = p, Score = ScoreNameSimilarity(p.Name, tokens) })
            .Where(x => x.Score >= minScore)
            .OrderByDescending(x => x.Score)
            .ThenByDescending(x => !string.IsNullOrWhiteSpace(x.Product.Barcode) ? 1 : 0)
            .ThenBy(x => x.Product.Name)
            .Select(x => x.Product)
            .FirstOrDefault();

        return best is null
            ? CatalogMatchResult.None
            : new CatalogMatchResult(best, IsExact: false);
    }

    private static InvoiceParseLineDto ToDto(InvoiceParseRawLine line, CatalogCandidate? match, bool isExact)
    {
        var status = match is null
            ? "unmatched"
            : isExact ? "exact" : "best_match";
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
            MatchStatus: status,
            MatchedProductId: match?.Id,
            MatchedProductName: match?.Name,
            MatchedBarcode: match?.Barcode,
            MatchedStockCode: match?.StockCode,
            MatchedSku: match?.Sku,
            MatchedCategory: match?.Category,
            MatchedUnitPrice: match?.UnitPrice,
            MatchedStockOnHand: match?.StockOnHand,
            TaxType: line.TaxType,
            TaxAmount: line.TaxAmount,
            ExpiryDate: line.ExpiryDate);
    }

    private static List<string> TokenizeName(string value)
    {
        return value
            .ToLowerInvariant()
            .Split([' ', '-', '/', ',', '.', '(', ')'], StringSplitOptions.RemoveEmptyEntries)
            .Where(t => t.Length >= 3)
            .Distinct()
            .ToList();
    }

    private static int ScoreNameSimilarity(string catalogName, IReadOnlyList<string> tokens)
    {
        var name = catalogName.ToLowerInvariant();
        return tokens.Count(token => name.Contains(token));
    }

    private sealed record CatalogCandidate(
        Guid Id,
        string Name,
        string NormalizedName,
        string? Barcode,
        string? StockCode,
        string? Sku,
        string Category,
        decimal UnitPrice,
        int StockOnHand);

    private readonly record struct CatalogMatchResult(CatalogCandidate? Product, bool IsExact)
    {
        public static CatalogMatchResult None => new(null, false);
    }
}
