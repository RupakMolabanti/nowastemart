namespace Supermarket.Application.Customer.Models;

public sealed record DiscountProductDto(
    Guid ProductId,
    string ProductName,
    string Category,
    Guid StoreId,
    string StoreName,
    decimal OriginalPrice,
    decimal DiscountPercent,
    decimal DiscountedPrice,
    DateOnly ExpiryDate,
    int AvailableQuantity,
    bool IsDamaged,
    string? DamageNotes,
    string? Barcode = null,
    string? Sku = null,
    string? ImageUrl = null,
    DateOnly? LatestExpiryDate = null);
