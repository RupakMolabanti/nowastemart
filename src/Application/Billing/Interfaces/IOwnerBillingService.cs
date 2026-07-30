using Supermarket.Application.Billing.Models;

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

    Task<bool> IsStoreEntitledAsync(Guid storeId, CancellationToken cancellationToken = default);
}