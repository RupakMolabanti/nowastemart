namespace Supermarket.Application.Inventory.Models;

public sealed record SetExpiryBySkuRequest(
    Guid StoreId,
    string Sku,
    DateOnly ExpiryDate,
    string? LotNumber = null);

public sealed record PendingExpiryItemDto(
    Guid InventoryItemId,
    Guid ProductId,
    string Sku,
    string ProductName,
    int Quantity,
    string? LotNumber);

public sealed record SetExpiryResult(
    Guid InventoryItemId,
    string Sku,
    DateOnly ExpiryDate,
    decimal DiscountPercent);
