namespace Supermarket.Application.Inventory.Models;

/// <summary>
/// Set a customer-facing deal on a product's inventory lots.
/// Provide either DiscountPercent or SalePrice (sale price wins when both are sent).
/// </summary>
public sealed record SetProductDealRequest(
    Guid ProductId,
    decimal? DiscountPercent = null,
    decimal? SalePrice = null);

public sealed record SetProductDealResult(
    Guid ProductId,
    string ProductName,
    decimal UnitPrice,
    decimal DiscountPercent,
    decimal SalePrice,
    int LotsUpdated);