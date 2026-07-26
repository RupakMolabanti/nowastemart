namespace Supermarket.Application.Analytics.Models;

public sealed record ProductSupplierCompareMatchDto(
    Guid ProductId,
    string Name,
    string? Sku,
    string? StockCode,
    string? Barcode,
    int StockOnHand,
    string? SuggestedSupplier,
    decimal? AvgUnitCost,
    string? SupplierReason);

public sealed record ProductSupplierCompareResponse(
    string Search,
    string Summary,
    Guid? CheapestProductId,
    string? CheapestProductName,
    string? CheapestSupplier,
    decimal? CheapestAvgUnitCost,
    IReadOnlyList<ProductSupplierCompareMatchDto> Matches);
