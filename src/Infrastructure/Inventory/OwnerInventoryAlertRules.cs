using System.Globalization;
using System.Text.RegularExpressions;

namespace Supermarket.Infrastructure.Inventory;

internal static class OwnerInventoryAlertRules
{
    public const int ExpiryWarningDays = 14;
    public const int LowStockThreshold = 5;
    public const int AlertDedupeDays = 1;

    private static readonly Regex LeadingTag = new(
        @"^\[(?<kind>inventory|product):(?<id>[0-9a-fA-F-]{36})\]",
        RegexOptions.Compiled | RegexOptions.CultureInvariant);

    private static readonly Regex DateTag = new(
        @"\[date:(?<date>\d{4}-\d{2}-\d{2})\]",
        RegexOptions.Compiled | RegexOptions.CultureInvariant);

    public static string BuildExpiryMessage(Guid inventoryItemId, string productName, DateOnly expiryDate) =>
        $"[inventory:{inventoryItemId}] {productName} expires on {expiryDate:yyyy-MM-dd}. Review discounts or promotions.";

    public static string BuildLowStockMessage(Guid productId, string productName, int availableQty) =>
        $"[product:{productId}] {productName}: only {availableQty} unit(s) left on hand. Restock soon.";

    public static bool MessageMatchesInventoryItem(string message, Guid inventoryItemId) =>
        message.Contains($"[inventory:{inventoryItemId}]", StringComparison.Ordinal);

    public static bool MessageMatchesProduct(string message, Guid productId) =>
        message.Contains($"[product:{productId}]", StringComparison.Ordinal);

    public static string InventoryKey(Guid inventoryItemId) => $"inventory:{inventoryItemId:D}";

    public static string ProductKey(Guid productId) => $"product:{productId:D}";

    /// <summary>"inventory:{id}" or "product:{id}" from the tag at the start of an alert message.</summary>
    public static string? AlertKey(string message)
    {
        var match = LeadingTag.Match(message);
        if (!match.Success)
            return null;
        return $"{match.Groups["kind"].Value}:{match.Groups["id"].Value.ToLowerInvariant()}";
    }

    public static bool TryGetTaggedId(string message, out string kind, out Guid id)
    {
        kind = "";
        id = Guid.Empty;
        var match = LeadingTag.Match(message);
        if (!match.Success || !Guid.TryParse(match.Groups["id"].Value, out id))
            return false;
        kind = match.Groups["kind"].Value;
        return true;
    }

    public static DateOnly? TaggedDate(string message)
    {
        var match = DateTag.Match(message);
        return match.Success
            && DateOnly.TryParseExact(match.Groups["date"].Value, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var date)
            ? date
            : null;
    }
}
