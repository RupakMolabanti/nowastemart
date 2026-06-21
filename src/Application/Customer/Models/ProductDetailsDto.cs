namespace Supermarket.Application.Customer.Models;

public sealed record ProductDetailsDto(
    Guid ProductId,
    string ProductName,
    string? Description,
    string Category,
    decimal UnitPrice,
    string? ImageUrl,
    string? Barcode,
    string? Sku,
    string? NutritionSummary,
    IReadOnlyList<DiscountProductDto> Offers);
