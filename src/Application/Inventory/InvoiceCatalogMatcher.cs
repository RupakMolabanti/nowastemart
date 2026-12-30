using Supermarket.Application.Common;

namespace Supermarket.Application.Inventory;

/// <summary>
/// Matches an invoice line to the store catalog.
/// Confident matches: barcode, remembered supplier code, then exact name.
/// A close name is only a suggestion.
/// </summary>
public static class InvoiceCatalogMatcher
{
    public sealed record CatalogProduct(
        Guid Id,
        string Name,
        string NormalizedName,
        string? Barcode,
        string? StockCode,
        string? Sku,
        string Category,
        decimal UnitPrice,
        int StockOnHand);

    public sealed record Match(CatalogProduct? Product, string Status)
    {
        public static Match None { get; } = new(null, "unmatched");
    }

    public static Match Find(
        string cleanedName,
        string? barcode,
        string? supplierCode,
        IReadOnlyList<CatalogProduct> catalog,
        IReadOnlyDictionary<string, Guid> supplierCodes)
    {
        if (catalog.Count == 0)
            return Match.None;

        var byBarcode = FindByBarcode(barcode, catalog);
        if (byBarcode is not null)
            return new Match(byBarcode, "exact");

        var code = (supplierCode ?? string.Empty).Trim();
        if (code.Length > 0 && supplierCodes.TryGetValue(code, out var mappedId))
        {
            var mapped = catalog.FirstOrDefault(p => p.Id == mappedId);
            if (mapped is not null)
                return new Match(mapped, "exact");
        }

        var normalized = ProductNameNormalizer.Normalize(cleanedName);
        if (normalized.Length > 0)
        {
            var exact = catalog.FirstOrDefault(p => p.NormalizedName == normalized);
            if (exact is not null)
                return new Match(exact, "exact");
        }

        var tokens = TokenizeName(cleanedName);
        if (tokens.Count == 0)
            return Match.None;

        var minScore = Math.Min(2, tokens.Count);
        var best = catalog
            .Where(p => InvoiceNameCompatibility.CanMatch(cleanedName, p.Name))
            .Select(p => new { Product = p, Score = ScoreNameSimilarity(p.Name, tokens) })
            .Where(x => x.Score >= minScore)
            .OrderByDescending(x => x.Score)
            .ThenByDescending(x => !string.IsNullOrWhiteSpace(x.Product.Barcode) ? 1 : 0)
            .ThenBy(x => x.Product.Name)
            .Select(x => x.Product)
            .FirstOrDefault();

        return best is null ? Match.None : new Match(best, "possible_match");
    }

    private static CatalogProduct? FindByBarcode(string? barcode, IReadOnlyList<CatalogProduct> catalog)
    {
        var keys = BarcodeNormalizer.MatchKeys(barcode);
        if (keys.Count == 0)
            return null;

        return catalog.FirstOrDefault(p =>
            !string.IsNullOrWhiteSpace(p.Barcode) &&
            BarcodeNormalizer.MatchKeys(p.Barcode).Any(k => keys.Contains(k, StringComparer.Ordinal)));
    }

    private static List<string> TokenizeName(string value) =>
        value
            .ToLowerInvariant()
            .Split([' ', '-', '/', ',', '.', '(', ')'], StringSplitOptions.RemoveEmptyEntries)
            .Where(t => t.Length >= 3)
            .Distinct()
            .ToList();

    private static int ScoreNameSimilarity(string catalogName, IReadOnlyList<string> tokens)
    {
        var name = catalogName.ToLowerInvariant();
        return tokens.Count(token => name.Contains(token));
    }
}
