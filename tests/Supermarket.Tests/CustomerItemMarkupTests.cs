using Supermarket.Application.Customer;
using Supermarket.Domain.Entities;
using Supermarket.Domain.Enums;

namespace Supermarket.Tests;

public sealed class CustomerItemMarkupTests
{
    [Fact]
    public void Adds_ten_cents_to_store_prices_and_keeps_zero()
    {
        Assert.Equal(6.09m, CustomerItemMarkup.Apply(5.99m));
        Assert.Equal(5.10m, CustomerItemMarkup.Apply(5.00m));
        Assert.Equal(0m, CustomerItemMarkup.Apply(0m));
        Assert.Equal(0.20m, CustomerItemMarkup.ForQuantity(2));
    }

    [Fact]
    public void Deal_was_price_matches_the_badge_and_keeps_the_ten_cent_deal_price()
    {
        var dealPrice = CustomerItemMarkup.Apply(5.00m);
        var wasPrice = CustomerItemMarkup.WasPriceForDisplayedDeal(
            CustomerItemMarkup.Apply(5.99m),
            dealPrice,
            16.53m);

        Assert.Equal(5.10m, dealPrice);
        Assert.Equal(6.14m, wasPrice);
        Assert.Equal(17, CustomerItemMarkup.DisplayPercent(16.53m));
        Assert.Equal(5.10m, Math.Round(wasPrice * 0.83m, 2, MidpointRounding.AwayFromZero));
        Assert.Equal(6.09m, CustomerItemMarkup.WasPriceForDisplayedDeal(6.09m, 6.09m, 0m));
    }

    [Fact]
    public void Cod_card_charge_includes_service_fee_and_item_markup()
    {
        var order = new Order
        {
            PaymentMethod = PaymentMethod.CashOnDelivery,
            ServiceFeeOnline = true,
            PlatformFeeAmount = 0.99m,
            ItemMarkupAmount = 0.20m,
            TotalAmount = 21.19m,
            AmountDue = 20.00m,
        };

        Assert.Equal(1.19m, order.OnlineChargeAmount);
    }
}
