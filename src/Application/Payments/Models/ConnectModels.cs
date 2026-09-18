namespace Supermarket.Application.Payments.Models;

public sealed record StoreConnectStatusDto(
    Guid StoreId,
    string StoreName,
    bool StripeEnabled,
    bool HasConnectedAccount,
    bool DetailsSubmitted,
    bool ChargesEnabled,
    bool PayoutsEnabled,
    bool ReadyForOnlinePayouts,
    string StatusLabel,
    string? StatusDetail,
    DateTime? UpdatedAtUtc);

public sealed record StoreConnectOnboardResponse(
    Guid StoreId,
    string OnboardingUrl,
    string StripeAccountId);