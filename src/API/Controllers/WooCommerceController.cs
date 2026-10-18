using Hangfire;
using Hangfire.States;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Supermarket.Application.WooCommerce.Interfaces;
using Supermarket.Application.WooCommerce.Models;

namespace Supermarket.Api.Controllers;

[ApiController]
[Route("api/integrations/woocommerce")]
[Authorize(Roles = "Owner,Admin")]
public sealed class WooCommerceController : ControllerBase
{
    private readonly IWooCommerceIntegrationService _wooCommerce;

    public WooCommerceController(IWooCommerceIntegrationService wooCommerce) => _wooCommerce = wooCommerce;

    [HttpGet("stores/{storeId:guid}")]
    public async Task<IActionResult> GetConnection(Guid storeId, CancellationToken cancellationToken)
    {
        var connection = await _wooCommerce.GetConnectionAsync(storeId, cancellationToken);
        return connection is null ? NotFound() : Ok(connection);
    }

    [HttpPost("connect")]
    public async Task<IActionResult> Connect([FromBody] WooCommerceConnectRequest request, CancellationToken cancellationToken)
        => Ok(await _wooCommerce.ConnectAsync(request, cancellationToken));

    [HttpPost("stores/{storeId:guid}/test")]
    public async Task<IActionResult> Test(Guid storeId, CancellationToken cancellationToken)
        => Ok(await _wooCommerce.TestConnectionAsync(storeId, cancellationToken));

    [HttpPost("stores/{storeId:guid}/sync-catalog")]
    public async Task<IActionResult> SyncCatalog(Guid storeId, CancellationToken cancellationToken)
    {
        var connection = await _wooCommerce.GetConnectionAsync(storeId, cancellationToken);
        if (connection?.SyncPausedUntilUtc is DateTime until && until > DateTime.UtcNow)
        {
            return Conflict(new
            {
                title = $"WooCommerce sync is paused until {until:u} UTC while you update POS after restocking."
            });
        }

        new BackgroundJobClient().Create<IWooCommerceIntegrationService>(
            s => s.SyncCatalogBackgroundAsync(storeId, default),
            new EnqueuedState("sync"));
        return Accepted(new
        {
            message = "Sync started in the background. Large catalogs (~3000 products) may take 5–10 minutes. Open Inventory when finished."
        });
    }

    [HttpPost("stores/{storeId:guid}/sync-orders")]
    public async Task<IActionResult> SyncOrders(Guid storeId, CancellationToken cancellationToken)
    {
        var connection = await _wooCommerce.GetConnectionAsync(storeId, cancellationToken);
        if (connection?.SyncPausedUntilUtc is DateTime until && until > DateTime.UtcNow)
        {
            return Conflict(new
            {
                title = $"WooCommerce sync is paused until {until:u} UTC while you update POS after restocking."
            });
        }

        new BackgroundJobClient().Create<IWooCommerceIntegrationService>(
            s => s.SyncOrdersBackgroundAsync(storeId, default),
            new EnqueuedState("sync"));
        return Accepted(new
        {
            message = "Order sync started in the background. Completed WooCommerce orders will appear in Trends & Insights."
        });
    }

    [HttpPost("sync-all")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> SyncAll(CancellationToken cancellationToken)
        => Ok(new { synced = await _wooCommerce.SyncAllActiveStoresAsync(cancellationToken) });
}
