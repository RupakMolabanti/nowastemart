using Supermarket.Domain.Entities;

namespace Supermarket.Application.Analytics;

public static class SupplierSuggestionHelper
{
    private sealed record SupplierStats(string Name, decimal AvgUnitCost, int TotalQuantity, DateTime LastReceivedAtUtc);

    public sealed record SupplierSuggestion(string SupplierName, decimal AvgUnitCost, string Reason);

    public static SupplierSuggestion? Resolve(IEnumerable<StockReceipt> receipts)
    {
        var ranked = receipts
            .Where(r => !string.IsNullOrWhiteSpace(r.SupplierName))
            .GroupBy(r => r.SupplierName!.Trim(), StringComparer.OrdinalIgnoreCase)
            .Select(g => new SupplierStats(
                g.Key,
                g.Average(x => x.UnitCostPrice),
                g.Sum(x => x.Quantity),
                g.Max(x => x.ReceivedAtUtc)))
            .OrderBy(s => s.AvgUnitCost)
            .ThenByDescending(s => s.LastReceivedAtUtc)
            .ToList();

        if (ranked.Count == 0)
            return null;

        var best = ranked[0];
        var reason = ranked.Count > 1
            ? $"Buy from {best.Name} at {best.AvgUnitCost:0.00} AUD avg — {ranked[1].Name} averaged {ranked[1].AvgUnitCost:0.00} AUD."
            : $"Previously bought from {best.Name} at {best.AvgUnitCost:0.00} AUD avg.";

        return new SupplierSuggestion(best.Name, best.AvgUnitCost, reason);
    }
}
