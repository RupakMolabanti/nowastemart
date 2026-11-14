namespace Supermarket.Application.Billing.Models;

public sealed record StoreBillingPlanOptionDto(
    string Plan,
    string Name,
    decimal PriceAud,
    bool PriceConfigured);

public sealed record StoreBillingStatusDto(
    Guid StoreId,
    string StoreName,
    string Status,
    bool IsEntitled,
    DateTime? CurrentPeriodEndUtc,
    decimal PriceAud,
    string? PriceId,
    bool IsBillingExempt = false,
    string Plan = "None",
    string PlanName = "None",
    decimal PresencePriceAud = 15,
    decimal ManagerPriceAud = 35,
    decimal SuperManagerPriceAud = 99,
    IReadOnlyList<StoreBillingPlanOptionDto>? AvailablePlans = null);

public sealed record CreateSubscriptionCheckoutRequest(
    Guid StoreId,
    string? Plan = null,
    string? SuccessUrl = null,
    string? CancelUrl = null);

public sealed record CreateSubscriptionCheckoutResponse(
    string CheckoutUrl,
    string SessionId);

public sealed record CreateBillingPortalRequest(
    Guid StoreId,
    string? ReturnUrl = null);

public sealed record CreateBillingPortalResponse(string PortalUrl);

public sealed record OwnerBillingCheckoutCompleted(
    string SessionId,
    string? CustomerId,
    string? SubscriptionId,
    Guid? StoreId,
    Guid? OwnerId);

public sealed record OwnerBillingSubscriptionSnapshot(
    string SubscriptionId,
    string Status,
    string? CustomerId,
    string? PriceId,
    DateTime? CurrentPeriodEndUtc,
    Guid? StoreId);
