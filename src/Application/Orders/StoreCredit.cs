namespace Supermarket.Application.Orders;

/// <summary>
/// Store credit is the amount the customer paid for goods and delivery.
/// The app service fee is kept and is never added to the wallet.
/// </summary>
public static class StoreCredit
{
    public static decimal ExcludingServiceFee(decimal totalAmount, decimal platformFeeAmount, decimal amountCollected)
    {
        var goodsAndDelivery = Math.Max(0m, totalAmount - Math.Max(0m, platformFeeAmount));
        var paid = Math.Max(0m, amountCollected);
        return Math.Round(Math.Min(paid, goodsAndDelivery), 2, MidpointRounding.AwayFromZero);
    }
}
