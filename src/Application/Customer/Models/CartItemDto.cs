namespace Supermarket.Application.Customer.Models;

public sealed record CartItemDto(
    Guid ProductId,
    string ProductName,
    string? Barcode,
    string? Sku,
    decimal UnitPrice,
    decimal? DiscountedUnitPrice,
    int Quantity,
    string? ImageUrl);
