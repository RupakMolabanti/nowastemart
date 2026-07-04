namespace Supermarket.Application.Inventory.Models;

public sealed record ClearExpiryDataResult(
    Guid? StoreId,
    int InventoryRowsReset,
    int OrderItemsCleared);
