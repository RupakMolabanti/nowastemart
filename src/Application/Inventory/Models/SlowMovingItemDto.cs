namespace Supermarket.Application.Inventory.Models;

public sealed record SlowMovingItemDto(
    Guid ProductId,
    string ProductName,
    string Category,
    Guid InventoryItemId,
    int OnHandQuantity,
    int UnitsSoldInPeriod,
    int? DaysSinceLastSale,
    decimal SellThroughRate);
