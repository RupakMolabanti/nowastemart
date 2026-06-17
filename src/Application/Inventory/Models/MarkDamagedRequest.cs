namespace Supermarket.Application.Inventory.Models;

public sealed record MarkDamagedRequest(Guid InventoryItemId, string? DamageNotes, decimal? DiscountPercent);