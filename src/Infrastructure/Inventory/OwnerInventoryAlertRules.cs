namespace Supermarket.Infrastructure.Inventory;

internal static class OwnerInventoryAlertRules
{
    public const int ExpiryWarningDays = 14;
    public const int LowStockThreshold = 5;
    public const int AlertDedupeDays = 1;

    public static string BuildExpiryMessage(Guid inventoryItemId, string productName, DateOnly expiryDate) =>
        $"[inventory:{inventoryItemId}] {productName} expires on {expiryDate:yyyy-MM-dd}. Review discounts or promotions.";

    public static string BuildLowStockMessage(Guid productId, string productName, int availableQty) =>
        $"[product:{productId}] {productName}: only {availableQty} unit(s) left on hand. Restock soon.";

    public static bool MessageMatchesInventoryItem(string message, Guid inventoryItemId) =>
        message.Contains($"[inventory:{inventoryItemId}]", StringComparison.Ordinal);

    public static bool MessageMatchesProduct(string message, Guid productId) =>
        message.Contains($"[product:{productId}]", StringComparison.Ordinal);
}
