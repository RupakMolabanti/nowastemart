namespace Supermarket.Application.Inventory.Models;

public sealed record OwnerProductDto(
    Guid ProductId,
    string? Sku,
    string? StockCode,
    string? Barcode,
    string Name,
    string Category,
    decimal UnitPrice,
    string? ImageUrl,
    int StockOnHand,
    decimal MaxDiscountPercent,
    DateOnly? NearestExpiry,
    bool NeedsOwnerExpiry);

public sealed record OwnerProductListResponse(
    Guid StoreId,
    int Page,
    int PageSize,
    int TotalCount,
    IReadOnlyList<OwnerProductDto> Items);
