namespace Supermarket.Application.Inventory.Models;

public sealed record InventoryUploadRow(
    Guid ProductId,
    int Quantity,
    DateOnly ExpiryDate,
    string? LotNumber);