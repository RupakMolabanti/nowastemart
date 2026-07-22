using Microsoft.EntityFrameworkCore;
using Supermarket.Application.Auth.Interfaces;
using Supermarket.Application.Common;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Application.Inventory.Interfaces;
using Supermarket.Application.Inventory.Models;

namespace Supermarket.Infrastructure.Inventory.Invoices;

public sealed class InvoiceParseService : IInvoiceParseService
{
    private readonly IApplicationDbContext _db;
    private readonly IStoreScopeService _storeScope;
    private readonly IReadOnlyList<IInvoiceLineParser> _parsers;

    public InvoiceParseService(
        IApplicationDbContext db,
        IStoreScopeService storeScope,
        IEnumerable<IInvoiceLineParser> parsers)
    {
        _db = db;
        _storeScope = storeScope;
        _parsers = parsers.ToList();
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
            throw new InvalidOperationException("Only PDF invoices are supported.");

        string text;
        try
        {
            text = PdfInvoiceTextExtractor.ExtractText(pdfStream);
        }
        catch (Exception ex)
        {
            throw new InvalidOperationException("Could not read this PDF. It may be scanned or corrupt.", ex);
        }

        if (string.IsNullOrWhiteSpace(text))
            throw new InvalidOperationException(
                "No text could be extracted from this PDF. Scanned image invoices are not supported yet.");

        // Dedicated parsers first; Generic is last-resort best-effort only.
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

        parser ??= fallback is not null && fallback.CanParse(text, null) ? fallback : null;

        if (parser is null)
        {
            throw new InvalidOperationException(
                "Could not read product lines from this PDF. Dedicated support: Chetak, Taj, Freshco, Sabrini, CHMFOODS/Royal Gold — or upload a clearer text invoice for best-effort parsing.");
        }

        var raw = parser.Parse(text);
        var catalog = await LoadCatalogAsync(storeId, cancellationToken);
        var lines = new List<InvoiceParseLineDto>(raw.Lines.Count);

        foreach (var line in raw.Lines)
        {
            var match = MatchCatalog(line.CleanedName, catalog);
            lines.Add(ToDto(line, match));
        }

        var supplierHint = string.IsNullOrWhiteSpace(supplierName)
            ? raw.SupplierHint
            : supplierName.Trim();

        return new InvoiceParseResult(
            SupplierHint: supplierHint,
            InvoiceNumber: raw.InvoiceNumber,
            InvoiceDate: raw.InvoiceDate,
            ParserUsed: parser.Name,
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

    private static CatalogCandidate? MatchCatalog(string cleanedName, IReadOnlyList<CatalogCandidate> catalog)
    {
        var normalized = ProductNameNormalizer.Normalize(cleanedName);
        if (normalized.Length == 0 || catalog.Count == 0)
            return null;

        var exact = catalog.FirstOrDefault(p => p.NormalizedName == normalized);
        if (exact is not null)
            return exact;

        var tokens = TokenizeName(cleanedName);
        if (tokens.Count == 0)
            return null;

        var minScore = Math.Min(2, tokens.Count);
        return catalog
            .Select(p => new { Product = p, Score = ScoreNameSimilarity(p.Name, tokens) })
            .Where(x => x.Score >= minScore)
            .OrderByDescending(x => x.Score)
            .ThenByDescending(x => !string.IsNullOrWhiteSpace(x.Product.Barcode) ? 1 : 0)
            .ThenBy(x => x.Product.Name)
            .Select(x => x.Product)
            .FirstOrDefault();
    }

    private static InvoiceParseLineDto ToDto(InvoiceParseRawLine line, CatalogCandidate? match)
    {
        var status = match is null ? "unmatched" : "matched";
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
            MatchedStockOnHand: match?.StockOnHand);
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
}
