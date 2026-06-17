using Hangfire;
using Supermarket.Application.WooCommerce.Interfaces;

namespace Supermarket.Api.Jobs;

public sealed class WooCommerceSyncJobs
{
    private readonly IWooCommerceIntegrationService _wooCommerce;

    public WooCommerceSyncJobs(IWooCommerceIntegrationService wooCommerce) => _wooCommerce = wooCommerce;

    [DisableConcurrentExecution(timeoutInSeconds: 3600)]
    public Task SyncCatalogForAllStoresAsync(CancellationToken cancellationToken = default)
        => _wooCommerce.SyncAllActiveStoresAsync(cancellationToken);
}
