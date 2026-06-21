namespace Supermarket.Application.Customer.Models;

public sealed record WishlistItemDto(
    Guid ProductId,
    string ProductName,
    string? Barcode,
    string? Sku,
    string Category,
    decimal UnitPrice,
    Guid StoreId,
    string StoreName,
    string? ImageUrl);
