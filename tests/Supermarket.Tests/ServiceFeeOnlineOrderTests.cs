using Supermarket.Application.Orders;
using Supermarket.Domain.Entities;
using Supermarket.Domain.Enums;

namespace Supermarket.Tests;

public sealed class ServiceFeeOnlineOrderTests
{
    private static Order CodOrder(bool serviceFeeOnline) => new()
    {
        PaymentMethod = PaymentMethod.CashOnDelivery,
        PaymentStatus = serviceFeeOnline ? PaymentStatus.Pending : PaymentStatus.NotRequired,
        ServiceFeeOnline = serviceFeeOnline,
        PlatformFeeAmount = 0.99m,
        TotalAmount = 20.99m,
        AmountDue = serviceFeeOnline ? 20.00m : 20.99m,
    };

    [Fact]
    public void Cod_order_charges_only_the_service_fee_by_card()
    {
        var order = CodOrder(serviceFeeOnline: true);
        Assert.Equal(0.99m, order.OnlineChargeAmount);
        order.ItemMarkupAmount = 0.30m;
        Assert.Equal(1.29m, order.OnlineChargeAmount);
        Assert.True(order.UsesOnlinePayment);
        Assert.False(order.OnlinePaymentSettled);
    }

    [Fact]
    public void Paying_the_fee_keeps_cod_cash_due_and_records_the_fee()
    {
        var order = CodOrder(serviceFeeOnline: true);
        order.MarkOnlinePaymentReceived(DateTime.UtcNow);

        Assert.True(order.OnlinePaymentSettled);
        Assert.Equal(PaymentStatus.NotRequired, order.PaymentStatus);
        Assert.NotNull(order.ServiceFeePaidAtUtc);
        Assert.Equal(20.00m, order.AmountDue);
    }

    [Fact]
    public void Card_order_becomes_paid()
    {
        var order = new Order
        {
            PaymentMethod = PaymentMethod.OnlineCard,
            PaymentStatus = PaymentStatus.Pending,
            TotalAmount = 20.99m,
            AmountDue = 20.99m,
            PlatformFeeAmount = 0.99m,
        };

        Assert.Equal(20.99m, order.OnlineChargeAmount);
        order.MarkOnlinePaymentReceived(DateTime.UtcNow);
        Assert.Equal(PaymentStatus.Paid, order.PaymentStatus);
        Assert.True(order.OnlinePaymentSettled);
    }

    [Fact]
    public void Legacy_cod_order_does_not_use_online_payment()
    {
        var order = CodOrder(serviceFeeOnline: false);
        Assert.False(order.UsesOnlinePayment);
    }

    [Fact]
    public void Cancelled_cod_order_credits_goods_only_never_the_fee()
    {
        // Wallet covered all goods and delivery; the fee was paid by card.
        var credit = StoreCredit.ExcludingServiceFee(totalAmount: 20.99m, platformFeeAmount: 0.99m, amountCollected: 20.00m);
        Assert.Equal(20.00m, credit);
    }

    [Fact]
    public void Return_refund_never_includes_the_service_fee()
    {
        var refund = StoreCredit.ExcludingServiceFee(20.99m, 0.99m, 20.99m);
        Assert.Equal(20.00m, refund);
    }
}
