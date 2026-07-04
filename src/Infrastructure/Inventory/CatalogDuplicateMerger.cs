using Microsoft.EntityFrameworkCore;
using Supermarket.Application.Common;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Application.Inventory.Models;
using Supermarket.Domain.Entities;

namespace Supermarket.Infrastructure.Inventory;

internal static class CatalogDuplicateMerger
{
    public static async Task<CatalogDuplicateMergeResult> MergeByNormalizedNameAsync(
        IApplicationDbContext db,
        Guid storeId,
        CancellationToken cancellationToken = default)
    {
        var products = await db.Products
            .Include(p => p.InventoryItems)
            .Where(p => p.StoreId == storeId && p.IsActive)
            .ToListAsync(cancellationToken);

        var mergedGroups = 0;
        var deactivated = 0;

        foreach (var group in products
                     .GroupBy(p => ProductNameNormalizer.Normalize(p.Name))
                     .Where(g => g.Key.Length > 0 && g.Count() > 1))
        {
            var list = group.ToList();
            var canonical = SelectCanonical(list);

            foreach (var duplicate in list.Where(p => p.Id != canonical.Id))
            {
                AbsorbDuplicate(db, canonical, duplicate);
                await ReassignProductReferencesAsync(db, duplicate.Id, canonical.Id, cancellationToken);
                duplicate.IsActive = false;
                deactivated++;
            }

            mergedGroups++;
        }

        if (deactivated > 0)
            await db.SaveChangesAsync(cancellationToken);

        return new CatalogDuplicateMergeResult(mergedGroups, deactivated);
    }

    internal static Product? FindExactNameMatch(IReadOnlyList<Product> products, string name)
    {
        var key = ProductNameNormalizer.Normalize(name);
        if (key.Length == 0)
            return null;

        var matches = products
            .Where(p => ProductNameNormalizer.Normalize(p.Name) == key)
            .ToList();

        return matches.Count == 0 ? null : SelectCanonical(matches);
    }

    private static Product SelectCanonical(IReadOnlyList<Product> products)
    {
        return products
            .OrderByDescending(CompletenessScore)
            .ThenByDescending(TotalStock)
            .ThenBy(p => p.CreatedAtUtc)
            .First();
    }

    private static int CompletenessScore(Product product)
    {
        var score = 0;
        if (!string.IsNullOrWhiteSpace(product.Barcode))
            score += 4;
        if (!string.IsNullOrWhiteSpace(product.Sku))
            score += 4;
        if (!string.IsNullOrWhiteSpace(product.StockCode))
            score += 2;
        return score;
    }

    private static int TotalStock(Product product)
        => product.InventoryItems.Sum(i => i.Quantity);

    private static void AbsorbDuplicate(IApplicationDbContext db, Product canonical, Product duplicate)
    {
        if (string.IsNullOrWhiteSpace(canonical.Barcode) && !string.IsNullOrWhiteSpace(duplicate.Barcode))
            canonical.Barcode = duplicate.Barcode.Trim();

        if (string.IsNullOrWhiteSpace(canonical.Sku) && !string.IsNullOrWhiteSpace(duplicate.Sku))
            canonical.Sku = duplicate.Sku.Trim();

        if (string.IsNullOrWhiteSpace(canonical.StockCode) && !string.IsNullOrWhiteSpace(duplicate.StockCode))
            canonical.StockCode = duplicate.StockCode.Trim();

        if (string.IsNullOrWhiteSpace(canonical.ImageUrl) && !string.IsNullOrWhiteSpace(duplicate.ImageUrl))
            canonical.ImageUrl = duplicate.ImageUrl;

        foreach (var duplicateInventory in duplicate.InventoryItems.ToList())
        {
            var match = canonical.InventoryItems.FirstOrDefault(i =>
                i.LotNumber == duplicateInventory.LotNumber
                && i.ExpiryDate == duplicateInventory.ExpiryDate
                && i.IsDamaged == duplicateInventory.IsDamaged);

            if (match is null)
            {
                duplicateInventory.ProductId = canonical.Id;
                canonical.InventoryItems.Add(duplicateInventory);
                continue;
            }

            match.Quantity += duplicateInventory.Quantity;
            match.ReservedQuantity += duplicateInventory.ReservedQuantity;
            match.LastReportedStockQuantity = Math.Max(
                match.LastReportedStockQuantity ?? 0,
                duplicateInventory.LastReportedStockQuantity ?? 0);
            db.Inventory.Remove(duplicateInventory);
        }
    }

    private static async Task ReassignProductReferencesAsync(
        IApplicationDbContext db,
        Guid fromProductId,
        Guid toProductId,
        CancellationToken cancellationToken)
    {
        foreach (var item in await db.CartItems.Where(i => i.ProductId == fromProductId).ToListAsync(cancellationToken))
            item.ProductId = toProductId;

        foreach (var item in await db.WishlistItems.Where(i => i.ProductId == fromProductId).ToListAsync(cancellationToken))
            item.ProductId = toProductId;

        foreach (var item in await db.OrderItems.Where(i => i.ProductId == fromProductId).ToListAsync(cancellationToken))
            item.ProductId = toProductId;

        foreach (var item in await db.PickupVisitItems.Where(i => i.ProductId == fromProductId).ToListAsync(cancellationToken))
            item.ProductId = toProductId;

        foreach (var item in await db.SaleEvents.Where(i => i.ProductId == fromProductId).ToListAsync(cancellationToken))
            item.ProductId = toProductId;

        foreach (var item in await db.StockReceipts.Where(i => i.ProductId == fromProductId).ToListAsync(cancellationToken))
            item.ProductId = toProductId;
    }
}
