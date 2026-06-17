namespace Supermarket.Infrastructure.WooCommerce;

internal static class WooCommerceStockDelta
{
    internal static string BuildExternalRef(Guid productId, Guid syncRunId) => $"wc-stock:{productId}:{syncRunId}";

    internal static int? InferSoldUnits(int? lastReportedStock, int newStockQuantity)
    {
        if (!lastReportedStock.HasValue || newStockQuantity >= lastReportedStock.Value)
            return null;

        return lastReportedStock.Value - newStockQuantity;
    }
}
