namespace Supermarket.Application.Orders;

/// <summary>
/// Marketplace fee charged on every customer order: 5% of goods+delivery plus A$0.40 flat. No maximum.
/// </summary>
public static class PlatformFee
{
    public const decimal Percent = 0.05m;
    public const decimal FlatAud = 0.40m;

    public static decimal Calculate(decimal merchandiseAndDeliveryAud)
    {
        var baseAmount = Math.Max(0m, merchandiseAndDeliveryAud);
        var percentPart = Math.Round(baseAmount * Percent, 2, MidpointRounding.AwayFromZero);
        return Math.Round(percentPart + FlatAud, 2, MidpointRounding.AwayFromZero);
    }
}