using Supermarket.Domain.Entities;

namespace Supermarket.Application.Analytics;

public static class RestockListSupplierHelper
{
    public sealed record LineInput(Guid ProductId, string ProductLabel, int Quantity);

    public sealed record LineBreakdown(
        Guid ProductId,
        string ProductLabel,
        int Quantity,
        decimal UnitCost,
        decimal LineTotal);

    public sealed record SupplierQuote(
        string SupplierName,
        int LinesCovered,
        int TotalLines,
        decimal EstimatedTotalCost,
        bool CoversFullList,
        IReadOnlyList<LineBreakdown> Lines,
        IReadOnlyList<string> MissingProductLabels);

    public sealed record Result(
        string? RecommendedSupplierName,
        decimal? RecommendedTotalCost,
        string Summary,
        IReadOnlyList<SupplierQuote> Quotes);

    public static Result Resolve(
        IReadOnlyList<LineInput> lines,
        IEnumerable<StockReceipt> receipts)
    {
        if (lines.Count == 0)
        {
            return new Result(
                null,
                null,
                "Add at least one product to compare suppliers.",
                Array.Empty<SupplierQuote>());
        }

        var productIds = lines.Select(l => l.ProductId).ToHashSet();
        var costByProductSupplier = BuildCostMatrix(receipts, productIds);
        var suppliers = costByProductSupplier.Values
            .SelectMany(m => m.Keys)
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();

        if (suppliers.Count == 0)
        {
            return new Result(
                null,
                null,
                "No supplier purchase history yet for these products. Record restocks with a supplier name to unlock list comparisons.",
                Array.Empty<SupplierQuote>());
        }

        var quotes = suppliers
            .Select(s => BuildQuote(s, lines, costByProductSupplier))
            .OrderByDescending(q => q.CoversFullList)
            .ThenBy(q => q.EstimatedTotalCost)
            .ThenByDescending(q => q.LinesCovered)
            .ToList();

        var fullCoverage = quotes.Where(q => q.CoversFullList).ToList();
        if (fullCoverage.Count > 0)
        {
            var best = fullCoverage[0];
            var summary = fullCoverage.Count > 1
                ? $"Buy the full list from {best.SupplierName} for about {best.EstimatedTotalCost:0.00} AUD — lowest total among suppliers that stock every item."
                : $"Buy the full list from {best.SupplierName} for about {best.EstimatedTotalCost:0.00} AUD.";

            if (fullCoverage.Count > 1)
            {
                var runnerUp = fullCoverage[1];
                var savings = runnerUp.EstimatedTotalCost - best.EstimatedTotalCost;
                if (savings > 0.01m)
                    summary += $" Saves about {savings:0.00} AUD vs {runnerUp.SupplierName}.";
            }

            return new Result(best.SupplierName, best.EstimatedTotalCost, summary, quotes);
        }

        var bestPartial = quotes[0];
        var partialSummary =
            $"No single supplier has supplied every item on this list. Closest match: {bestPartial.SupplierName} covers {bestPartial.LinesCovered}/{bestPartial.TotalLines} lines for about {bestPartial.EstimatedTotalCost:0.00} AUD (missing {bestPartial.MissingProductLabels.Count} item(s)).";

        return new Result(null, null, partialSummary, quotes);
    }

    private static Dictionary<Guid, Dictionary<string, decimal>> BuildCostMatrix(
        IEnumerable<StockReceipt> receipts,
        HashSet<Guid> productIds)
    {
        return receipts
            .Where(r => productIds.Contains(r.ProductId) && !string.IsNullOrWhiteSpace(r.SupplierName))
            .GroupBy(r => r.ProductId)
            .ToDictionary(
                g => g.Key,
                g => g
                    .GroupBy(r => r.SupplierName!.Trim(), StringComparer.OrdinalIgnoreCase)
                    .ToDictionary(
                        sg => sg.Key,
                        sg => sg.Average(x => x.UnitCostPrice),
                        StringComparer.OrdinalIgnoreCase));
    }

    private static SupplierQuote BuildQuote(
        string supplierName,
        IReadOnlyList<LineInput> lines,
        Dictionary<Guid, Dictionary<string, decimal>> costByProductSupplier)
    {
        var breakdown = new List<LineBreakdown>();
        var missing = new List<string>();

        foreach (var line in lines)
        {
            if (costByProductSupplier.TryGetValue(line.ProductId, out var supplierCosts)
                && TryGetCost(supplierCosts, supplierName, out var unitCost))
            {
                breakdown.Add(new LineBreakdown(
                    line.ProductId,
                    line.ProductLabel,
                    line.Quantity,
                    unitCost,
                    unitCost * line.Quantity));
            }
            else
            {
                missing.Add(line.ProductLabel);
            }
        }

        var totalCost = breakdown.Sum(x => x.LineTotal);
        return new SupplierQuote(
            supplierName,
            breakdown.Count,
            lines.Count,
            totalCost,
            missing.Count == 0,
            breakdown,
            missing);
    }

    private static bool TryGetCost(
        Dictionary<string, decimal> supplierCosts,
        string supplierName,
        out decimal unitCost)
    {
        foreach (var (name, cost) in supplierCosts)
        {
            if (string.Equals(name, supplierName, StringComparison.OrdinalIgnoreCase))
            {
                unitCost = cost;
                return true;
            }
        }

        unitCost = 0;
        return false;
    }
}
