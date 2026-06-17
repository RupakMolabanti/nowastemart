namespace Supermarket.Infrastructure.Inventory;

internal static class SlowMovingStockAnalyzer
{
    public const decimal SellThroughThreshold = 0.15m;
    public const int MinOnHandUnits = 3;

    public static bool IsSlowMoving(int availableQty, int salesInPeriod) =>
        availableQty >= MinOnHandUnits &&
        (salesInPeriod == 0 || salesInPeriod < (int)Math.Ceiling(availableQty * SellThroughThreshold));

    public static decimal SellThroughRate(int availableQty, int salesInPeriod) =>
        availableQty <= 0 ? 0m : Math.Round((decimal)salesInPeriod / availableQty, 3);

    public static string BuildAlertMessage(Guid productId, string productName, int onHand, int sold, int lookbackDays) =>
        $"[product:{productId}] {productName}: {onHand} on hand, {sold} sold in last {lookbackDays} days. Consider a promotion or smaller reorder.";

    public static bool MessageMatchesProduct(string message, Guid productId) =>
        message.Contains($"[product:{productId}]", StringComparison.Ordinal);
}
