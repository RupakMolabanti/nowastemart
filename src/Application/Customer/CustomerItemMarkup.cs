namespace Supermarket.Application.Customer;

/// <summary>
/// Customer-app shelf prices are the store price plus this amount per unit.
/// Store records, manager screens, and store payouts stay on the store price.
/// A deal keeps the store discount badge. The crossed-out price is set so that
/// badge percent off the crossed-out price equals the marked-up deal price.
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

    /// <summary>
    /// Whole-number badge shown in the customer app. Matches JavaScript Math.round.
    /// </summary>
    public static int DisplayPercent(decimal discountPercent)
    {
        if (discountPercent <= 0m)
            return 0;
        var rounded = (int)Math.Round(discountPercent, MidpointRounding.AwayFromZero);
        return rounded < 1 ? 0 : rounded;
    }

    /// <summary>
    /// Crossed-out price for a customer deal. <paramref name="customerOriginalPrice"/> and
    /// <paramref name="customerDealPrice"/> are already marked up. The deal price is unchanged.
    /// </summary>
    public static decimal WasPriceForDisplayedDeal(
        decimal customerOriginalPrice,
        decimal customerDealPrice,
        decimal discountPercent)
    {
        var badge = DisplayPercent(discountPercent);
        if (badge <= 0 || badge >= 100 || customerDealPrice <= 0m || customerDealPrice >= customerOriginalPrice)
            return customerOriginalPrice;

        var factor = (100m - badge) / 100m;
        var exact = customerDealPrice / factor;
        var center = Math.Round(exact, 2, MidpointRounding.AwayFromZero);

        decimal? best = null;
        var bestPayMiss = 2;
        var bestBadgeMiss = 2;
        var bestDistance = decimal.MaxValue;

        for (var delta = -8; delta <= 8; delta++)
        {
            var candidate = center + (delta * 0.01m);
            if (candidate <= customerDealPrice)
                continue;

            var paid = Math.Round(candidate * factor, 2, MidpointRounding.AwayFromZero);
            var implied = (candidate - customerDealPrice) / candidate * 100m;
            var payMiss = paid == customerDealPrice ? 0 : 1;
            var badgeMiss = DisplayPercent(implied) == badge ? 0 : 1;
            var distance = Math.Abs(candidate - exact);
            if (best is null
                || payMiss < bestPayMiss
                || (payMiss == bestPayMiss && badgeMiss < bestBadgeMiss)
                || (payMiss == bestPayMiss && badgeMiss == bestBadgeMiss && distance < bestDistance))
            {
                best = candidate;
                bestPayMiss = payMiss;
                bestBadgeMiss = badgeMiss;
                bestDistance = distance;
            }
        }

        return best ?? Math.Max(customerOriginalPrice, customerDealPrice + 0.01m);
    }
}
