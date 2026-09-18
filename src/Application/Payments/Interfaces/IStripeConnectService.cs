using Supermarket.Application.Payments.Models;

namespace Supermarket.Application.Payments.Interfaces;

public interface IStripeConnectService
{
    Task<StoreConnectStatusDto> GetStatusAsync(Guid storeId, CancellationToken cancellationToken = default);

    Task<StoreConnectOnboardResponse> StartOnboardingAsync(
        Guid storeId,
        string? returnUrl,
        string? refreshUrl,
        CancellationToken cancellationToken = default);

    Task SyncAccountByStripeIdAsync(string stripeAccountId, CancellationToken cancellationToken = default);

    Task<StoreConnectStatusDto> RefreshStatusAsync(Guid storeId, CancellationToken cancellationToken = default);
}