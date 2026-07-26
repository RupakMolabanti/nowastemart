using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Supermarket.Application.Analytics.Interfaces;
using Supermarket.Application.Analytics.Models;
using Supermarket.Application.Auth.Interfaces;

namespace Supermarket.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize(Roles = "Owner,Admin")]
public sealed class AnalyticsController : ControllerBase
{
    private readonly IAnalyticsService _analytics;
    private readonly IStoreScopeService _storeScope;

    public AnalyticsController(IAnalyticsService analytics, IStoreScopeService storeScope)
    {
        _analytics = analytics;
        _storeScope = storeScope;
    }

    [HttpGet("stores/{storeId:guid}/trends")]
    public async Task<IActionResult> StoreTrends(
        Guid storeId,
        [FromQuery] DateTime? from,
        [FromQuery] DateTime? to,
        CancellationToken cancellationToken)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);
        return Ok(await _analytics.GetStoreTrendsAsync(storeId, from, to, cancellationToken));
    }

    [HttpGet("stores/{storeId:guid}/catalog-insights")]
    public async Task<IActionResult> CatalogInsights(Guid storeId, CancellationToken cancellationToken)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);
        return Ok(await _analytics.GetCatalogInsightsAsync(storeId, cancellationToken));
    }

    [HttpGet("stores/{storeId:guid}/order-suggestions")]
    public async Task<IActionResult> OrderSuggestions(
        Guid storeId,
        [FromQuery] DateTime? from,
        [FromQuery] DateTime? to,
        CancellationToken cancellationToken)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);
        return Ok(await _analytics.GetOrderSuggestionsAsync(storeId, from, to, cancellationToken));
    }

    [HttpPost("stores/{storeId:guid}/restock-list-supplier")]
    public async Task<IActionResult> RestockListSupplier(
        Guid storeId,
        [FromBody] RestockListSupplierRequest request,
        CancellationToken cancellationToken)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);
        return Ok(await _analytics.GetRestockListSupplierSuggestionAsync(storeId, request, cancellationToken));
    }

    [HttpGet("stores/{storeId:guid}/product-supplier-compare")]
    public async Task<IActionResult> ProductSupplierCompare(
        Guid storeId,
        [FromQuery] string search,
        CancellationToken cancellationToken)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);
        if (string.IsNullOrWhiteSpace(search) || search.Trim().Length < 2)
            return BadRequest(new { title = "Enter at least 2 characters to compare brands and suppliers." });

        return Ok(await _analytics.CompareProductSuppliersBySearchAsync(storeId, search, cancellationToken));
    }
}
