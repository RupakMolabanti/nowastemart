using Microsoft.EntityFrameworkCore;
using Supermarket.Application.Auth.Interfaces;
using Supermarket.Application.Common;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Application.Inventory;
using Supermarket.Application.Inventory.Interfaces;
using Supermarket.Application.Inventory.Models;

namespace Supermarket.Infrastructure.Inventory.Invoices;

public sealed class InvoiceParseService : IInvoiceParseService
{
    private readonly IApplicationDbContext _db;
    private readonly IStoreScopeService _storeScope;
    private readonly IReadOnlyList<IInvoiceLineParser> _parsers;
    private readonly IInvoiceLayoutOcrService _layoutOcr;

    public InvoiceParseService(
        IApplicationDbContext db,
        IStoreScopeService storeScope,
        IEnumerable<IInvoiceLineParser> parsers,
        IInvoiceLayoutOcrService layoutOcr)
    {
        _db = db;
        _storeScope = storeScope;
        _parsers = parsers.ToList();
        _layoutOcr = layoutOcr;
    }

    public async Task<InvoiceParseResult> ParseAsync(
        Guid storeId,
        Stream pdfStream,
        string? fileName,
        string? supplierName,
        CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);

        if (pdfStream is null || !pdfStream.CanRead)
            throw new InvalidOperationException("PDF stream is required.");

        var extension = Path.GetExtension(fileName ?? string.Empty);
        if (!string.IsNullOrEmpty(extension) &&
            !extension.Equals(".pdf", StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException(
                "Use layout-extract for image invoices (JPG/PNG), or upload a text PDF.");

        string text;
        try
        {
            text = PdfInvoiceTextExtractor.ExtractText(pdfStream);
        }
        catch (Exception ex)
        {
            throw new InvalidOperationException(
                "Could not read this PDF. It may be scanned — try invoice layout extract (OCR) instead.", ex);
        }

        if (string.IsNullOrWhiteSpace(text))
            throw new InvalidOperationException(
                "No text could be extracted from this PDF. Use invoice layout extract (OCR) for scanned or photo invoices.");

        // Dedicated parsers first; Generic is last-resort best-effort only.
        var parser = ResolveParser(text, supplierName);

        if (parser is null)
        {
            throw new InvalidOperationException(
                "Could not read product lines from this PDF. Dedicated support: Chetak, Taj, Freshco, Sabrini, CHMFOODS/Royal Gold — or use layout extract (OCR) and map columns.");
        }

        var raw = parser.Parse(text);
        return await ToParseResultAsync(storeId, supplierName, parser.Name, raw, cancellationToken);
    }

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

        // Buffer so we can OCR, then optionally re-read PDF text for dedicated parsers.
        await using var buffer = new MemoryStream();
        await documentStream.CopyToAsync(buffer, cancellationToken);
        buffer.Position = 0;

        var ocr = await _layoutOcr.ExtractTablesAsync(buffer, fileName, cancellationToken);
        var tables = ocr.Tables
            .Select((t, i) => new InvoiceLayoutTableDto(i, t.RowCount, t.ColumnCount, t.Cells))
            .ToList();

        InvoiceLayoutColumnGuess? guess = null;
        if (tables.Count > 0)
        {
            var mapped = InvoiceLayoutColumnMapper.GuessMapping(tables[0].Cells);
            if (mapped is not null)
                guess = mapped with { TableIndex = 0 };
        }

        string? pdfText = null;
        if (extension.Equals(".pdf", StringComparison.OrdinalIgnoreCase))
        {
            try
            {
                buffer.Position = 0;
                pdfText = PdfInvoiceTextExtractor.ExtractText(buffer);
            }
            catch
            {
                // Scanned PDFs often have no extractable text — OCR text is enough for parser hints.
            }
        }

        var parserText = !string.IsNullOrWhiteSpace(pdfText) ? pdfText! : ocr.RawText;
        var (detectedParser, parserLineCount) = TryPreviewParser(parserText, supplierName);

        var previewSource = !string.IsNullOrWhiteSpace(ocr.RawText) ? ocr.RawText : (pdfText ?? "");
        var preview = previewSource.Length <= 400
            ? previewSource
            : previewSource[..400] + "…";

        var warnings = new List<string>();
        if (tables.Count > 0)
        {
            warnings.Add(
                "Review the table and confirm column labels before applying. OCR may misread blurry photos.");
        }
        else
        {
            warnings.Add("OCR found no table grid — using text parser when available.");
        }

        if (!string.IsNullOrWhiteSpace(detectedParser) && parserLineCount is int n && n > 0)
        {
            warnings.Add(
                tables.Count > 0
                    ? $"{detectedParser} also recognized this invoice ({n} line{(n == 1 ? "" : "s")}). Confirm OCR columns — mapped lines are what get loaded."
                    : $"{detectedParser} recognized {n} line{(n == 1 ? "" : "s")} from text.");
        }

        return new InvoiceLayoutExtractResult(
            OcrConfigured: true,
            FileName: fileName,
            RawTextPreview: string.IsNullOrWhiteSpace(preview) ? null : preview,
            Tables: tables,
            Warnings: warnings,
            SuggestedMapping: guess,
            DetectedParserName: detectedParser,
            ParserLineCount: parserLineCount);
    }

    /// <summary>
    /// After OCR, try dedicated/generic parsers on text so the UI can hint which supplier format matched.
    /// Does not replace the OCR column-mapping path.
    /// </summary>
    private (string? ParserName, int? LineCount) TryPreviewParser(string text, string? supplierName)
    {
        if (string.IsNullOrWhiteSpace(text))
            return (null, null);

        var parser = ResolveParser(text, supplierName);
        if (parser is null)
            return (null, null);

        try
        {
            var raw = parser.Parse(text);
            var count = raw.Lines.Count;
            return count > 0 ? (parser.Name, count) : (parser.Name, 0);
        }
        catch
        {
            return (parser.Name, null);
        }
    }

    private IInvoiceLineParser? ResolveParser(string text, string? supplierName)
    {
        var dedicated = _parsers.Where(p => !IsFallbackParser(p)).ToList();
        var fallback = _parsers.FirstOrDefault(IsFallbackParser);

        IInvoiceLineParser? parser = null;
        if (!string.IsNullOrWhiteSpace(supplierName))
        {
            parser = dedicated.FirstOrDefault(p => p.CanParse(string.Empty, supplierName))
                     ?? dedicated.FirstOrDefault(p => p.CanParse(text, null));
        }
        else
        {
            parser = dedicated.FirstOrDefault(p => p.CanParse(text, null));
        }

        return parser ?? (fallback is not null && fallback.CanParse(text, null) ? fallback : null);
    }

    public async Task<InvoiceParseResult> ApplyLayoutAsync(
        Guid storeId,
        InvoiceLayoutApplyRequest request,
        CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);

        var rawLines = InvoiceLayoutColumnMapper.Apply(
            request.Cells,
            request.HeaderRowIndex,
            request.NameCol,
            request.QtyCol,
            request.UnitCostCol,
            request.LineTotalCol,
            request.TaxCol,
            request.TaxAmountCol,
            request.ExpiryCol);

        if (rawLines.Count == 0)
            throw new InvalidOperationException(
                "No product lines found with this column mapping. Check name/qty/cost columns and header row.");

        var raw = new InvoiceParseRawResult(
            SupplierHint: string.IsNullOrWhiteSpace(request.SupplierName) ? "Unknown supplier" : request.SupplierName.Trim(),
            InvoiceNumber: null,
            InvoiceDate: null,
            Lines: rawLines,
            Warnings: ["Mapped from OCR layout table — review qty and cost before saving."]);

        return await ToParseResultAsync(storeId, request.SupplierName, "LayoutOCR", raw, cancellationToken);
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

    private static bool IsFallbackParser(IInvoiceLineParser parser)
        => string.Equals(parser.Name, GenericInvoiceParser.ParserName, StringComparison.OrdinalIgnoreCase);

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
