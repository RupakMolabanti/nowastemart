using Supermarket.Application.Analytics.Models;

namespace Supermarket.Application.Analytics.Interfaces;

public interface IAnalyticsService
{
    Task<SalesTrendResponse> GetStoreTrendsAsync(
        Guid storeId,
        DateTime? fromUtc = null,
        DateTime? toUtc = null,
        CancellationToken cancellationToken = default);

    Task<CatalogInsightsResponse> GetCatalogInsightsAsync(
        Guid storeId,
        CancellationToken cancellationToken = default);

    Task<OrderSuggestionsResponse> GetOrderSuggestionsAsync(
        Guid storeId,
        DateTime? fromUtc = null,
        DateTime? toUtc = null,
        CancellationToken cancellationToken = default);

    Task<RestockListSupplierResponse> GetRestockListSupplierSuggestionAsync(
        Guid storeId,
        RestockListSupplierRequest request,
        CancellationToken cancellationToken = default);

    Task<ProductSupplierCompareResponse> CompareProductSuppliersBySearchAsync(
        Guid storeId,
        string search,
        CancellationToken cancellationToken = default);
}