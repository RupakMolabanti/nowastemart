using Supermarket.Domain.Common;
using Supermarket.Domain.Enums;

namespace Supermarket.Domain.Entities;

public sealed class Order : AuditableEntity
{
    public Guid CustomerId { get; set; }
    public User Customer { get; set; } = null!;

    /// <summary>Set when this order was placed from a group store cart.</summary>
    public Guid? GroupOrderId { get; set; }

    public Guid StoreId { get; set; }
    public Store Store { get; set; } = null!;

    public OrderStatus Status { get; set; }

    public FulfillmentType FulfillmentType { get; set; }
    public PaymentMethod PaymentMethod { get; set; }
    public PaymentStatus PaymentStatus { get; set; }

    public decimal SubtotalAmount { get; set; }
    public decimal DiscountAmount { get; set; }
    public decimal DeliveryFee { get; set; }

    /// <summary>Marketplace service fee on goods+delivery: ≤150 A$0.99; ≤250 A$1.49; else A$1.99.</summary>
    public decimal PlatformFeeAmount { get; set; }

    /// <summary>Customer-app item markup kept by the marketplace: A$0.10 per priced unit.</summary>
    public decimal ItemMarkupAmount { get; set; }

    public decimal TotalAmount { get; set; }

    /// <summary>Wallet credit applied at checkout (AUD).</summary>
    public decimal WalletAmountApplied { get; set; }

    /// <summary>Amount still owed after wallet (card / cash). Equals TotalAmount - WalletAmountApplied.</summary>
    public decimal AmountDue { get; set; }

    /// <summary>When true, a return refund was credited to the customer wallet.</summary>
    public bool RefundedToWallet { get; set; }

    public DateTime? PlacedAtUtc { get; set; }
    public DateTime? PlannedPickupAtUtc { get; set; }
    public DateTime? DeliveryEtaUtc { get; set; }

    public string? CustomerNotes { get; set; }

    /// <summary>Customer allows a different brand if the ordered brand is unavailable.</summary>
    public bool AllowBrandSubstitution { get; set; }

    public string? DeliveryAddressLine1 { get; set; }
    public string? DeliveryAddressLine2 { get; set; }
    public string? DeliveryCity { get; set; }
    public string? DeliveryPostalCode { get; set; }
    public string? DeliveryPhone { get; set; }
    public double? DeliveryLatitude { get; set; }
    public double? DeliveryLongitude { get; set; }

    public DeliveryPreference? DeliveryPreference { get; set; }
    public string? DeliveryPreferenceNote { get; set; }

    /// <summary>Store credit issued when marked unavailable (AUD).</summary>
    public decimal UnavailableCreditAmount { get; set; }

    public DateTime? PayInStoreReceivedAtUtc { get; set; }
    public string? ThirdPartyProvider { get; set; }
    public string? ThirdPartyQuoteId { get; set; }
    public string? ThirdPartyTrackingId { get; set; }
    public string? ThirdPartyTrackingUrl { get; set; }
    public string? ThirdPartySupportReference { get; set; }

    public string? StripeCheckoutSessionId { get; set; }
    public string? StripePaymentIntentId { get; set; }

    /// <summary>
    /// Cash on delivery only: the app service fee is charged online at checkout and the rest is paid in cash.
    /// While unpaid the order stays hidden from the store (PaymentStatus Pending).
    /// </summary>
    public bool ServiceFeeOnline { get; set; }

    /// <summary>When the online service fee payment succeeded. The fee is never refunded.</summary>
    public DateTime? ServiceFeePaidAtUtc { get; set; }

    /// <summary>Order needs a successful online payment (full card order, or the COD service fee).</summary>
    public bool UsesOnlinePayment => PaymentMethod == PaymentMethod.OnlineCard || ServiceFeeOnline;

    /// <summary>True once the required online payment (card order, or COD service fee) has succeeded.</summary>
    public bool OnlinePaymentSettled => ServiceFeeOnline
        ? ServiceFeePaidAtUtc is not null
        : PaymentStatus == PaymentStatus.Paid;

    /// <summary>
    /// Records a successful online payment. A card order becomes Paid.
    /// A COD order stays NotRequired because the goods and delivery are still paid in cash.
    /// </summary>
    public void MarkOnlinePaymentReceived(DateTime nowUtc)
    {
        if (ServiceFeeOnline)
        {
            ServiceFeePaidAtUtc ??= nowUtc;
            PaymentStatus = PaymentStatus.NotRequired;
            return;
        }

        PaymentStatus = PaymentStatus.Paid;
    }

    /// <summary>Amount the customer pays by card for this order.</summary>
    public decimal OnlineChargeAmount => ServiceFeeOnline
        ? PlatformFeeAmount + ItemMarkupAmount
        : WalletAmountApplied > 0 || AmountDue > 0 ? AmountDue : TotalAmount;

    public ICollection<OrderItem> Items { get; set; } = [];
    public ICollection<OrderStatusHistory> StatusHistory { get; set; } = [];
}
