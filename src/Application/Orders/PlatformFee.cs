namespace Supermarket.Application.Orders;

/// <summary>
/// Marketplace service fee on goods+delivery (AUD):
/// ≤150 → A$0.99; ≤250 → A$1.49; otherwise A$1.99.
/// </summary>
public static class PlatformFee
{
    public const decimal Tier1MaxAud = 150m;
    public const decimal Tier2MaxAud = 250m;
    public const decimal Tier1FeeAud = 0.99m;
    public const decimal Tier2FeeAud = 1.49m;
    public const decimal Tier3FeeAud = 1.99m;

    public static decimal Calculate(decimal merchandiseAndDeliveryAud)
    {
        var baseAmount = Math.Max(0m, merchandiseAndDeliveryAud);
        if (baseAmount <= Tier1MaxAud)
            return Tier1FeeAud;
        if (baseAmount <= Tier2MaxAud)
            return Tier2FeeAud;
        return Tier3FeeAud;
    }
}
