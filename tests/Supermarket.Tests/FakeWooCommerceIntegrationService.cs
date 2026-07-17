using Supermarket.Application.WooCommerce.Interfaces;
using Supermarket.Application.WooCommerce.Models;

namespace Supermarket.Tests;

internal sealed class FakeWooCommerceIntegrationService : IWooCommerceIntegrationService
{
    public DateTime? LastPausedUntilUtc { get; private set; }

    public Task<DateTime?> PauseSyncForMinutesAsync(Guid storeId, int minutes, CancellationToken cancellationToken = default)
    {
        LastPausedUntilUtc = DateTime.UtcNow.AddMinutes(minutes);
        return Task.FromResult(LastPausedUntilUtc);
    }

    public Task<WooCommerceConnectionDto?> GetConnectionAsync(Guid storeId, CancellationToken cancellationToken = default)
        => Task.FromResult<WooCommerceConnectionDto?>(null);

    public Task<WooCommerceConnectionDto> ConnectAsync(WooCommerceConnectRequest request, CancellationToken cancellationToken = default)
        => throw new NotSupportedException();

    public Task<WooCommerceTestResult> TestConnectionAsync(Guid storeId, CancellationToken cancellationToken = default)
        => throw new NotSupportedException();

    public Task<WooCommerceCatalogSyncResult> SyncCatalogAsync(Guid storeId, CancellationToken cancellationToken = default)
        => throw new NotSupportedException();

    public Task SyncCatalogBackgroundAsync(Guid storeId, CancellationToken cancellationToken = default)
        => Task.CompletedTask;

    public Task<WooCommerceOrderSyncResult> SyncOrdersAsync(Guid storeId, CancellationToken cancellationToken = default)
        => throw new NotSupportedException();

    public Task SyncOrdersBackgroundAsync(Guid storeId, CancellationToken cancellationToken = default)
        => Task.CompletedTask;

    public Task<int> SyncAllActiveStoreOrdersAsync(CancellationToken cancellationToken = default)
        => Task.FromResult(0);

    public Task<int> SyncAllActiveStoresAsync(CancellationToken cancellationToken = default)
        => Task.FromResult(0);

    public Task BootstrapFromConfigurationAsync(CancellationToken cancellationToken = default)
        => Task.CompletedTask;

    public Task<WooCommerceProductImagePushResult> PushProductImageAsync(
        Guid storeId,
        Guid productId,
        string imageUrl,
        CancellationToken cancellationToken = default)
        => Task.FromResult(new WooCommerceProductImagePushResult(false, false, "Not connected (test fake)."));
}
