using Supermarket.Application.Billing.Models;
using Supermarket.Domain.Enums;

namespace Supermarket.Application.Billing.Interfaces;

public interface IOwnerBillingService
{
    Task<StoreBillingStatusDto> GetStatusAsync(Guid storeId, CancellationToken cancellationToken = default);

    Task<CreateSubscriptionCheckoutResponse> CreateCheckoutAsync(
        CreateSubscriptionCheckoutRequest request,
        CancellationToken cancellationToken = default);

    Task<CreateBillingPortalResponse> CreatePortalAsync(
        CreateBillingPortalRequest request,
        CancellationToken cancellationToken = default);

    Task ApplyCheckoutCompletedAsync(
        OwnerBillingCheckoutCompleted data,
        CancellationToken cancellationToken = default);

    Task ApplySubscriptionSnapshotAsync(
        OwnerBillingSubscriptionSnapshot data,
        CancellationToken cancellationToken = default);

    /// <summary>True when the store has at least Presence (or is billing-exempt).</summary>
    Task<bool> IsStoreEntitledAsync(Guid storeId, CancellationToken cancellationToken = default);

    Task<StorePlan> GetStorePlanAsync(Guid storeId, CancellationToken cancellationToken = default);

    Task<bool> HasMinimumPlanAsync(
        Guid storeId,
        StorePlan minimum,
        CancellationToken cancellationToken = default);
}
