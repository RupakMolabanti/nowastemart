using System.Text;
using System.Text.RegularExpressions;

namespace Supermarket.Application.Analytics;

/// <summary>
/// Builds low-stock restock suggestions (same brand/vendor + cheaper alternative)
/// for digest emails and the owner overview.
/// </summary>
public static class LowStockRestockSuggestionHelper
{
    private static readonly HashSet<string> StopTokens = new(StringComparer.OrdinalIgnoreCase)
    {
        "the", "and", "for", "with", "from", "pack", "pkt", "box", "ctn", "pcs", "pc",
        "powder", "ground", "organic", "fresh", "pure", "extra", "premium", "special",
        "original", "classic", "value", "family", "size", "new", "hot", "mild",
        "whole", "seed", "seeds", "leaf", "leaves", "dried", "raw"
    };

    private static readonly Regex SizeTokenRegex = new(
        @"^(\d+([./]\d+)?\s*(g|kg|ml|l|ltr|litre|liter|oz|lb|pcs?|pc|pkt|pack)?|\d+x\d+)$",
        RegexOptions.Compiled | RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    public sealed record Suggestion(
        Guid ProductId,
        string ProductName,
        int AvailableQty,
        string? SameSupplier,
        decimal? SameAvgUnitCost,
        bool IsCheapestMatched,
        string SameLine,
        string? AlternativeKind,
        string? AlternativeProductName,
        string? AlternativeSupplier,
        decimal? AlternativeAvgUnitCost,
        string? AlternativeLine,
        string EmailDetail);

    /// <summary>
    /// Picks a catalog search term from a product name (e.g. "MDH Cardamom 50g" → "cardamom").
    /// </summary>
    public static string? DeriveCompareSearch(string? productName)
    {
        if (string.IsNullOrWhiteSpace(productName))
            return null;

        var tokens = productName
            .ToLowerInvariant()
            .Split([' ', '-', '/', ',', '.', '(', ')', '+', '&'], StringSplitOptions.RemoveEmptyEntries)
            .Select(t => t.Trim())
            .Where(t => t.Length >= 4)
            .Where(t => !StopTokens.Contains(t))
            .Where(t => !SizeTokenRegex.IsMatch(t))
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();

        if (tokens.Count == 0)
            return null;

        return tokens
            .Select((t, i) => (Token: t, Index: i))
            .OrderByDescending(x => x.Token.Length)
            .ThenByDescending(x => x.Index)
            .Select(x => x.Token)
            .First();
    }

    public static Suggestion BuildSuggestion(
        Guid productId,
        string productName,
        int availableQty,
        ProductSupplierCompareHelper.Result? compare)
    {
        var qtyLabel = availableQty == 1 ? "1 unit left" : $"{availableQty} unit(s) left";
        if (compare is null || compare.Matches.Count == 0)
        {
            return new Suggestion(
                productId,
                productName,
                availableQty,
                null,
                null,
                false,
                "No buy history to compare yet.",
                null,
                null,
                null,
                null,
                null,
                qtyLabel);
        }

        var self = compare.Matches.FirstOrDefault(m => m.ProductId == productId);
        var cheapest = compare.Matches.FirstOrDefault(m => m.AvgUnitCost is not null);
        var cheaperAlt = compare.Matches.FirstOrDefault(m =>
            m.ProductId != productId && m.AvgUnitCost is not null);

        string sameLine;
        string? sameSupplier = null;
        decimal? sameCost = null;
        var isCheapest = cheapest is not null && cheapest.ProductId == productId;

        if (self?.SuggestedSupplier is not null && self.AvgUnitCost is not null)
        {
            sameSupplier = self.SuggestedSupplier;
            sameCost = self.AvgUnitCost;
            sameLine = isCheapest
                ? $"Restock from {sameSupplier} at {sameCost:0.00} AUD avg (cheapest matched option)."
                : $"Restock from {sameSupplier} at {sameCost:0.00} AUD avg.";
        }
        else
        {
            sameLine = "No buy history yet for this product.";
        }

        string? altKind = null;
        string? altName = null;
        string? altSupplier = null;
        decimal? altCost = null;
        string? altLine = null;

        if (cheaperAlt is not null
            && self?.AvgUnitCost is decimal selfCost
            && cheaperAlt.AvgUnitCost is decimal cheaperCost
            && cheaperCost < selfCost - 0.009m)
        {
            altKind = "Cheaper";
            altName = cheaperAlt.Name;
            altSupplier = cheaperAlt.SuggestedSupplier;
            altCost = cheaperCost;
            altLine = $"{cheaperAlt.Name} from {cheaperAlt.SuggestedSupplier} at {cheaperCost:0.00} AUD avg.";
        }
        else if (cheaperAlt is not null && self?.AvgUnitCost is null)
        {
            altKind = "Option";
            altName = cheaperAlt.Name;
            altSupplier = cheaperAlt.SuggestedSupplier;
            altCost = cheaperAlt.AvgUnitCost;
            altLine = $"{cheaperAlt.Name} from {cheaperAlt.SuggestedSupplier} at {cheaperAlt.AvgUnitCost:0.00} AUD avg.";
        }
        else if (cheaperAlt is not null
                 && self?.AvgUnitCost is decimal own
                 && cheaperAlt.AvgUnitCost is decimal other
                 && other >= own - 0.009m
                 && !string.Equals(cheaperAlt.SuggestedSupplier, self.SuggestedSupplier, StringComparison.OrdinalIgnoreCase))
        {
            altKind = "Alternate";
            altName = cheaperAlt.Name;
            altSupplier = cheaperAlt.SuggestedSupplier;
            altCost = other;
            altLine = $"{cheaperAlt.Name} from {cheaperAlt.SuggestedSupplier} at {other:0.00} AUD avg.";
        }

        var email = new StringBuilder();
        email.Append(qtyLabel);
        email.AppendLine();
        email.Append($"      Same: {(self?.SuggestedSupplier is not null && self.AvgUnitCost is not null
            ? $"restock {self.Name} from {self.SuggestedSupplier} at {self.AvgUnitCost:0.00} AUD avg{(isCheapest ? " (cheapest matched option)" : "")}."
            : "no buy history yet for this product.")}");
        if (altKind is not null && altLine is not null)
        {
            email.AppendLine();
            email.Append($"      {altKind}: {altLine}");
        }

        return new Suggestion(
            productId,
            productName,
            availableQty,
            sameSupplier,
            sameCost,
            isCheapest,
            sameLine,
            altKind,
            altName,
            altSupplier,
            altCost,
            altLine,
            email.ToString());
    }

    public static string BuildDetail(
        int availableQty,
        Guid lowStockProductId,
        ProductSupplierCompareHelper.Result? compare)
        => BuildSuggestion(lowStockProductId, "", availableQty, compare).EmailDetail;
}