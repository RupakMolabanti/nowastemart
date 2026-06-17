namespace Supermarket.Application.Inventory.Models;

public sealed record DiscountOverrideRequest(Guid InventoryItemId, decimal DiscountPercent);