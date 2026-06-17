namespace Supermarket.Application.Analytics.Models;

public sealed record CatalogInsightsResponse(
    Guid StoreId,
    int TotalProducts,
    int TotalStockUnits,
    decimal TotalRetailValue,
    int OutOfStockProducts,
    int NeedsExpiryCount,
    int ExpiringWithin7Days,
    IReadOnlyList<CategoryTrendDto> StockByCategory,
    IReadOnlyList<ProductTrendDto> TopProductsByStock,
    IReadOnlyDictionary<string, int> ExpiryBuckets);
