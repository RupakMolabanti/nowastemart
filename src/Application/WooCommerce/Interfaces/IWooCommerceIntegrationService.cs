using Supermarket.Application.WooCommerce.Models;

namespace Supermarket.Application.WooCommerce.Interfaces;

public interface IWooCommerceIntegrationService
{
    Task<WooCommerceConnectionDto?> GetConnectionAsync(Guid storeId, CancellationToken cancellationToken = default);

    Task<WooCommerceConnectionDto> ConnectAsync(WooCommerceConnectRequest request, CancellationToken cancellationToken = default);

    Task<WooCommerceTestResult> TestConnectionAsync(Guid storeId, CancellationToken cancellationToken = default);

    Task<WooCommerceCatalogSyncResult> SyncCatalogAsync(Guid storeId, CancellationToken cancellationToken = default);

    Task SyncCatalogBackgroundAsync(Guid storeId, CancellationToken cancellationToken = default);

    Task<WooCommerceOrderSyncResult> SyncOrdersAsync(Guid storeId, CancellationToken cancellationToken = default);

    Task SyncOrdersBackgroundAsync(Guid storeId, CancellationToken cancellationToken = default);

    Task<int> SyncAllActiveStoreOrdersAsync(CancellationToken cancellationToken = default);

    Task<int> SyncAllActiveStoresAsync(CancellationToken cancellationToken = default);

    Task BootstrapFromConfigurationAsync(CancellationToken cancellationToken = default);

    /// <summary>Pause WooCommerce catalog and order sync (e.g. after restock while POS is updated).</summary>
    Task<DateTime?> PauseSyncForMinutesAsync(Guid storeId, int minutes, CancellationToken cancellationToken = default);

    /// <summary>
    /// Push a product image URL to the matching WooCommerce product (matched by SKU, then barcode).
    /// No-ops with a message when WooCommerce is not connected or the product cannot be found.
    /// Does not require an HTTP user context (safe for Hangfire / background jobs).
    /// </summary>
    Task<WooCommerceProductImagePushResult> PushProductImageAsync(
        Guid storeId,
        Guid productId,
        string imageUrl,
        CancellationToken cancellationToken = default);
}
