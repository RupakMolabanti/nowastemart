namespace Supermarket.Application.Analytics.Models;

public sealed record SalesTrendResponse(
    Guid StoreId,
    DateTime RangeFromUtc,
    DateTime RangeToUtc,
    int TotalUnitsSold,
    decimal TotalRevenue,
    IReadOnlyList<ProductTrendDto> TopProducts,
    IReadOnlyList<DailyTrendDto> SalesByDay,
    IReadOnlyList<CategoryTrendDto> SalesByCategory,
    IReadOnlyDictionary<string, int> SalesBySeason);
