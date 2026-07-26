using Supermarket.Domain.Entities;

namespace Supermarket.Application.Analytics;

/// <summary>
/// Ranks catalog products matching a generic search by historical buy cost
/// (cheapest average unit cost + supplier from stock receipts).
/// </summary>
public static class ProductSupplierCompareHelper
{
    public sealed record ProductInput(
        Guid ProductId,
        string Name,
        string? Sku,
        string? StockCode,
        string? Barcode,
        int StockOnHand);

    public sealed record Match(
        Guid ProductId,
        string Name,
        string? Sku,
        string? StockCode,
        string? Barcode,
        int StockOnHand,
        string? SuggestedSupplier,
        decimal? AvgUnitCost,
        string? SupplierReason);

    public sealed record Result(
        string Summary,
        Guid? CheapestProductId,
        string? CheapestProductName,
        string? CheapestSupplier,
        decimal? CheapestAvgUnitCost,
        IReadOnlyList<Match> Matches);

    public static Result Resolve(string search, IReadOnlyList<ProductInput> products, IEnumerable<StockReceipt> receipts)
    {
        var query = search.Trim();
        if (products.Count == 0)
        {
            return new Result(
                $"No catalog products match “{query}”.",
                null,
                null,
                null,
                null,
                Array.Empty<Match>());
        }

        var receiptsByProduct = receipts
            .Where(r => !string.IsNullOrWhiteSpace(r.SupplierName))
            .GroupBy(r => r.ProductId)
            .ToDictionary(g => g.Key, g => g.ToList());

        var matches = products
            .Select(p =>
            {
                if (!receiptsByProduct.TryGetValue(p.ProductId, out var productReceipts))
                {
                    return new Match(
                        p.ProductId,
                        p.Name,
                        p.Sku,
                        p.StockCode,
                        p.Barcode,
                        p.StockOnHand,
                        null,
                        null,
                        "No buy history yet — restock with a supplier to compare prices.");
                }

                var hint = SupplierSuggestionHelper.Resolve(productReceipts);
                if (hint is null)
                {
                    return new Match(
                        p.ProductId,
                        p.Name,
                        p.Sku,
                        p.StockCode,
                        p.Barcode,
                        p.StockOnHand,
                        null,
                        null,
                        "No buy history yet — restock with a supplier to compare prices.");
                }

                return new Match(
                    p.ProductId,
                    p.Name,
                    p.Sku,
                    p.StockCode,
                    p.Barcode,
                    p.StockOnHand,
                    hint.SupplierName,
                    hint.AvgUnitCost,
                    hint.Reason);
            })
            .OrderBy(m => m.AvgUnitCost is null ? 1 : 0)
            .ThenBy(m => m.AvgUnitCost ?? decimal.MaxValue)
            .ThenBy(m => m.Name, StringComparer.OrdinalIgnoreCase)
            .ToList();

        var cheapest = matches.FirstOrDefault(m => m.AvgUnitCost is not null);
        if (cheapest is null)
        {
            return new Result(
                $"Found {matches.Count} match(es) for “{query}”, but none have supplier buy history yet.",
                null,
                null,
                null,
                null,
                matches);
        }

        var summary =
            $"Cheapest: {cheapest.Name} from {cheapest.SuggestedSupplier} at {cheapest.AvgUnitCost:0.00} AUD avg";
        var withHistory = matches.Count(m => m.AvgUnitCost is not null);
        if (withHistory > 1)
        {
            var runnerUp = matches.First(m => m.ProductId != cheapest.ProductId && m.AvgUnitCost is not null);
            summary +=
                $" — next is {runnerUp.Name} from {runnerUp.SuggestedSupplier} at {runnerUp.AvgUnitCost:0.00} AUD avg.";
        }
        else
        {
            summary += ".";
        }

        return new Result(
            summary,
            cheapest.ProductId,
            cheapest.Name,
            cheapest.SuggestedSupplier,
            cheapest.AvgUnitCost,
            matches);
    }
}
