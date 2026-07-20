namespace Supermarket.Application.Customer.Models;

public sealed record CartDto(
    Guid CartId,
    Guid StoreId,
    string StoreName,
    IReadOnlyList<CartItemDto> Items,
    decimal Subtotal = 0m);
