using Supermarket.Application.Orders;

namespace Supermarket.Tests;

public sealed class StoreCreditTests
{
    [Fact]
    public void Paid_order_credit_excludes_the_service_fee()
    {
        var credit = StoreCredit.ExcludingServiceFee(totalAmount: 20.99m, platformFeeAmount: 0.99m, amountCollected: 20.99m);
        Assert.Equal(20.00m, credit);
    }

    [Fact]
    public void Unpaid_order_has_no_store_credit()
    {
        var credit = StoreCredit.ExcludingServiceFee(totalAmount: 20.99m, platformFeeAmount: 0.99m, amountCollected: 0m);
        Assert.Equal(0m, credit);
    }

    [Fact]
    public void Partial_wallet_is_credited_up_to_goods_and_delivery()
    {
        var credit = StoreCredit.ExcludingServiceFee(totalAmount: 20.99m, platformFeeAmount: 0.99m, amountCollected: 5m);
        Assert.Equal(5m, credit);
    }
}