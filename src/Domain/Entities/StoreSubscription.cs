using Supermarket.Domain.Common;
using Supermarket.Domain.Enums;

namespace Supermarket.Domain.Entities;

public sealed class StoreSubscription : AuditableEntity
{
    public Guid StoreId { get; set; }
    public Store Store { get; set; } = null!;

    public string? StripeCustomerId { get; set; }
    public string? StripeSubscriptionId { get; set; }
    public string? StripePriceId { get; set; }

    public StoreSubscriptionStatus Status { get; set; } = StoreSubscriptionStatus.Inactive;
    public DateTime? CurrentPeriodEndUtc { get; set; }

    public static bool IsEntitled(StoreSubscriptionStatus status)
        => status is StoreSubscriptionStatus.Active or StoreSubscriptionStatus.Trialing;
}