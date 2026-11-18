using Microsoft.EntityFrameworkCore;
using Supermarket.Domain.Entities;

namespace Supermarket.Infrastructure.Persistence.FullTextSearch;

public static class ProductFullTextSearch
{
    public static IQueryable<Product> WhereMatchesSearch(
        this IQueryable<Product> products,
        string? searchTerm)
    {
        if (string.IsNullOrWhiteSpace(searchTerm))
            return products;

        var query = searchTerm.Trim();
        var escaped = EscapeLikePattern(query);

        // Single-letter queries: prefix match only. Leading-wildcard ILIKE ("%a%") is too
        // slow on the full catalog and timed out in the app.
        if (query.Length == 1)
        {
            var prefix = $"{escaped}%";
            return products.Where(p =>
                EF.Functions.ILike(p.Name, prefix)
                || (p.DisplayName != null && EF.Functions.ILike(p.DisplayName, prefix))
                || EF.Functions.ILike(p.Category, prefix)
                || (p.Barcode != null && EF.Functions.ILike(p.Barcode, prefix)));
        }

        var like = $"%{escaped}%";

        // 2-character queries: FTS often misses substrings / stopwords — use contains.
        if (query.Length == 2)
        {
            return products.Where(p =>
                EF.Functions.ILike(p.Name, like)
                || (p.DisplayName != null && EF.Functions.ILike(p.DisplayName, like))
                || EF.Functions.ILike(p.Category, like)
                || (p.Barcode != null && EF.Functions.ILike(p.Barcode, like)));
        }

        return products.Where(p =>
            p.SearchVector.Matches(EF.Functions.WebSearchToTsQuery("english", query))
            || EF.Functions.ILike(p.Name, like)
            || (p.DisplayName != null && EF.Functions.ILike(p.DisplayName, like))
            || EF.Functions.ILike(p.Category, like)
            || (p.Barcode != null && EF.Functions.ILike(p.Barcode, like)));
    }

    private static string EscapeLikePattern(string value) =>
        value
            .Replace("\\", "\\\\", StringComparison.Ordinal)
            .Replace("%", "\\%", StringComparison.Ordinal)
            .Replace("_", "\\_", StringComparison.Ordinal);
}
