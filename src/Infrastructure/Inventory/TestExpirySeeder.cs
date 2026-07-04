using Microsoft.EntityFrameworkCore;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Application.Inventory.Models;
using Supermarket.Domain.Entities;

namespace Supermarket.Infrastructure.Inventory;

/// <summary>Dev/test helper — writes expiry dates to DB only (IsManualExpiryOverride blocks WC sync overwrite).</summary>
public static class TestExpirySeeder
{
    private static readonly int[] ExpiryOffsetsDays = [3, 7, 14, 21, 30, 45, 60, 90];

    public static async Task<SeedTestExpiryResult> SeedAsync(
        IApplicationDbContext db,
        Guid storeId,
        CancellationToken cancellationToken = default)
    {
        var today = DateOnly.FromDateTime(DateTime.UtcNow);

        var products = await db.Products
            .AsNoTracking()
            .Where(p => p.StoreId == storeId && p.IsActive)
            .OrderBy(p => p.Sku)
            .ThenBy(p => p.Name)
            .Select(p => new { p.Id, p.UnitPrice })
            .ToListAsync(cancellationToken);

        if (products.Count == 0)
            return new SeedTestExpiryResult(storeId, 0, 0, 0, new Dictionary<string, int>());

        var productIds = products.Select(p => p.Id).ToList();
        var inventoryRows = await db.Inventory
            .Where(i => productIds.Contains(i.ProductId))
            .ToListAsync(cancellationToken);

        var primaryByProduct = inventoryRows
            .GroupBy(i => i.ProductId)
            .ToDictionary(
                g => g.Key,
                g => g.OrderByDescending(i => i.LotNumber == "WC-SYNC")
                    .ThenByDescending(i => i.Quantity)
                    .First());

        var created = 0;
        var updated = 0;
        var distribution = new Dictionary<string, int>();

        for (var index = 0; index < products.Count; index++)
        {
            var product = products[index];
            var offsetDays = ExpiryOffsetsDays[index % ExpiryOffsetsDays.Length];
            var expiry = today.AddDays(offsetDays);
            var bucket = BucketLabel(offsetDays);

            if (!primaryByProduct.TryGetValue(product.Id, out var inventory))
            {
                inventory = new InventoryItem
                {
                    ProductId = product.Id,
                    Quantity = 5,
                    ReservedQuantity = 0,
                    LotNumber = "TEST-EXPIRY",
                    LastReportedStockQuantity = 5
                };
                db.Inventory.Add(inventory);
                primaryByProduct[product.Id] = inventory;
                created++;
            }
            else
            {
                updated++;
                if (inventory.Quantity <= 0)
                    inventory.Quantity = 5;
            }

            inventory.ExpiryDate = expiry;
            inventory.NeedsOwnerExpiry = false;
            inventory.IsManualExpiryOverride = true;

            if (!inventory.IsManualDiscountOverride)
            {
                var discount = ResolveDiscount(expiry);
                inventory.DiscountPercent = discount;
                inventory.DiscountedUnitPrice = product.UnitPrice * (1m - discount / 100m);
            }

            distribution[bucket] = distribution.GetValueOrDefault(bucket) + 1;
        }

        await db.SaveChangesAsync(cancellationToken);

        return new SeedTestExpiryResult(storeId, products.Count, created, updated, distribution);
    }

    /// <summary>
    /// Clears seeded / entered expiry dates so owners can set them again via pending expiry or restock.
    /// Keeps columns; resets inventory to NeedsOwnerExpiry with a placeholder date and no expiry-based discount.
    /// </summary>
    public static async Task<ClearExpiryDataResult> ClearAsync(
        IApplicationDbContext db,
        Guid? storeId = null,
        CancellationToken cancellationToken = default)
    {
        var placeholderExpiry = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(90));

        var inventoryQuery = db.Inventory
            .Include(i => i.Product)
            .AsQueryable();

        if (storeId.HasValue)
            inventoryQuery = inventoryQuery.Where(i => i.Product.StoreId == storeId.Value);

        var inventoryRows = await inventoryQuery.ToListAsync(cancellationToken);

        foreach (var inventory in inventoryRows)
        {
            inventory.ExpiryDate = placeholderExpiry;
            inventory.NeedsOwnerExpiry = true;
            inventory.IsManualExpiryOverride = false;

            if (!inventory.IsManualDiscountOverride)
            {
                inventory.DiscountPercent = 0m;
                inventory.DiscountedUnitPrice = inventory.Product.UnitPrice;
            }
        }

        var orderItemsQuery = db.OrderItems.AsQueryable();
        if (storeId.HasValue)
            orderItemsQuery = orderItemsQuery.Where(i => i.Order.StoreId == storeId.Value);

        var orderItems = await orderItemsQuery.ToListAsync(cancellationToken);
        foreach (var item in orderItems)
            item.ExpiryDate = null;

        await db.SaveChangesAsync(cancellationToken);

        return new ClearExpiryDataResult(storeId, inventoryRows.Count, orderItems.Count);
    }

    private static string BucketLabel(int offsetDays) => offsetDays switch
    {
        <= 3 => "≤ 3 days",
        <= 7 => "≤ 1 week",
        <= 14 => "≤ 2 weeks",
        <= 30 => "≤ 1 month",
        _ => "Later"
    };

    private static decimal ResolveDiscount(DateOnly expiryDate)
    {
        var daysLeft = expiryDate.DayNumber - DateOnly.FromDateTime(DateTime.UtcNow).DayNumber;
        if (daysLeft <= 1) return 50m;
        if (daysLeft <= 3) return 30m;
        if (daysLeft <= 7) return 15m;
        return 0m;
    }
}
