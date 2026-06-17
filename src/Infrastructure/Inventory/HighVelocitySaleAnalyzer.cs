namespace Supermarket.Infrastructure.Inventory;

internal static class HighVelocitySaleAnalyzer
{
    public const int DailyUnitsThreshold = 7;

    public static bool ExceedsDailyThreshold(int unitsSoldToday) => unitsSoldToday > DailyUnitsThreshold;

    public static string BuildAlertMessage(Guid productId, string productName, int unitsSoldToday, DateOnly saleDate) =>
        $"[product:{productId}][date:{saleDate:yyyy-MM-dd}] {productName}: {unitsSoldToday} sold today. " +
        "This product's shelf compartment is likely to be vacant — consider restocking soon.";

    public static bool MessageMatchesProductAndDate(string message, Guid productId, DateOnly saleDate) =>
        message.Contains($"[product:{productId}][date:{saleDate:yyyy-MM-dd}]", StringComparison.Ordinal);
}
