namespace Supermarket.Application.Inventory.Models;

public sealed record SeedTestExpiryResult(
    Guid StoreId,
    int ProductsProcessed,
    int InventoryCreated,
    int InventoryUpdated,
    IReadOnlyDictionary<string, int> ExpiryDistribution);
