namespace Supermarket.Application.Customer;

/// <summary>
/// Customer-app shelf prices are the store price plus this amount per unit.
/// Store records, manager screens, and store payouts stay on the store price.
/// </summary>
public static class CustomerItemMarkup
{
    public const decimal PerUnitAud = 0.10m;

    public static decimal Apply(decimal storePrice) =>
        storePrice <= 0m
            ? storePrice
            : Math.Round(storePrice + PerUnitAud, 2, MidpointRounding.AwayFromZero);

    public static decimal? Apply(decimal? storePrice) =>
        storePrice is null ? null : Apply(storePrice.Value);

    public static decimal ForQuantity(int quantity) =>
        Math.Round(PerUnitAud * Math.Max(0, quantity), 2, MidpointRounding.AwayFromZero);

    public static decimal ForPricedQuantity(decimal storeUnitPrice, int quantity) =>
        storeUnitPrice > 0m ? ForQuantity(quantity) : 0m;
}
