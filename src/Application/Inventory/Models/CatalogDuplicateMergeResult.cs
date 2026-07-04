namespace Supermarket.Application.Inventory.Models;

public sealed record CatalogDuplicateMergeResult(
    int MergedGroups,
    int DeactivatedProducts);
