using Microsoft.EntityFrameworkCore;
using Supermarket.Application.Common;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Application.Inventory.Models;
using Supermarket.Domain.Entities;

namespace Supermarket.Infrastructure.Inventory;

public static class CatalogDuplicateMerger
{
    public static async Task<CatalogDuplicateMergeResult> MergeByNormalizedNameAsync(
        IApplicationDbContext db,
        Guid storeId,
        CancellationToken cancellationToken = default)
    {
        var products = await db.Products
            .Where(p => p.StoreId == storeId && p.IsActive)
            .ToListAsync(cancellationToken);

        if (products.Count == 0)
            return new CatalogDuplicateMergeResult(0, 0);

        var productIds = products.Select(p => p.Id).ToList();
        var inventoryByProductId = (await db.Inventory
                .Where(i => productIds.Contains(i.ProductId))
                .ToListAsync(cancellationToken))
            .GroupBy(i => i.ProductId)
            .ToDictionary(g => g.Key, g => g.ToList());

        foreach (var product in products)
        {
            product.InventoryItems = inventoryByProductId.GetValueOrDefault(product.Id) ?? [];
        }

        var usedSkus = products
            .Where(p => !string.IsNullOrWhiteSpace(p.Sku))
            .Select(p => p.Sku!.Trim())
            .ToHashSet(StringComparer.OrdinalIgnoreCase);
        var usedStockCodes = products
            .Where(p => !string.IsNullOrWhiteSpace(p.StockCode))
            .Select(p => p.StockCode!.Trim())
            .ToHashSet(StringComparer.OrdinalIgnoreCase);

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
                var skuToCopy = string.IsNullOrWhiteSpace(duplicate.Sku) ? null : duplicate.Sku.Trim();
                var stockCodeToCopy = string.IsNullOrWhiteSpace(duplicate.StockCode) ? null : duplicate.StockCode.Trim();
                var barcodeToCopy = string.IsNullOrWhiteSpace(duplicate.Barcode) ? null : duplicate.Barcode.Trim();

                if (skuToCopy is not null)
                    usedSkus.Remove(skuToCopy);
                if (stockCodeToCopy is not null)
                    usedStockCodes.Remove(stockCodeToCopy);

                ClearDuplicateIdentifiers(duplicate, usedSkus, usedStockCodes);
                await db.SaveChangesAsync(cancellationToken);

                ApplyAbsorbedCodes(canonical, skuToCopy, stockCodeToCopy, barcodeToCopy, usedSkus, usedStockCodes);
                if (string.IsNullOrWhiteSpace(canonical.ImageUrl) && !string.IsNullOrWhiteSpace(duplicate.ImageUrl))
                    canonical.ImageUrl = duplicate.ImageUrl;
                AbsorbDuplicateInventory(db, canonical, duplicate);
                await ReassignProductReferencesAsync(db, duplicate.Id, canonical.Id, cancellationToken);
                duplicate.IsActive = false;
                deactivated++;
                await db.SaveChangesAsync(cancellationToken);
            }

            mergedGroups++;
        }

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

        return matches.Count == 0 ? null : PickCanonical(matches);
    }

    public static Product PickCanonical(IReadOnlyList<Product> products)
        => SelectCanonical(products);

    public static Product PickStockCodeTarget(IReadOnlyList<Product> products)
        => products
            .OrderByDescending(p => string.IsNullOrWhiteSpace(p.Barcode) ? 0 : 10)
            .ThenByDescending(CompletenessScore)
            .ThenByDescending(TotalStock)
            .ThenBy(p => p.CreatedAtUtc)
            .First();

    public static async Task<int> BackfillStockCodesFromNameSiblingsAsync(
        IApplicationDbContext db,
        Guid storeId,
        CancellationToken cancellationToken = default)
    {
        var products = await db.Products
            .Where(p => p.StoreId == storeId && p.IsActive)
            .ToListAsync(cancellationToken);

        var usedStockCodes = products
            .Where(p => !string.IsNullOrWhiteSpace(p.StockCode))
            .GroupBy(p => p.StockCode!.Trim(), StringComparer.OrdinalIgnoreCase)
            .ToDictionary(g => g.Key, g => g.Select(p => p.Id).ToHashSet(), StringComparer.OrdinalIgnoreCase);

        var updated = 0;
        foreach (var group in products
                     .GroupBy(p => ProductNameNormalizer.Normalize(p.Name))
                     .Where(g => g.Key.Length > 0))
        {
            var codes = group
                .Where(p => !string.IsNullOrWhiteSpace(p.StockCode))
                .Select(p => p.StockCode!.Trim())
                .Distinct(StringComparer.OrdinalIgnoreCase)
                .ToList();
            if (codes.Count != 1)
                continue;

            var code = codes[0];
            var cleared = false;

            foreach (var duplicate in group.Where(p =>
                         string.IsNullOrWhiteSpace(p.Barcode)
                         && string.Equals(p.StockCode, code, StringComparison.OrdinalIgnoreCase)))
            {
                duplicate.StockCode = null;
                if (usedStockCodes.TryGetValue(code, out var holders))
                    holders.Remove(duplicate.Id);
                cleared = true;
            }

            if (cleared)
                await db.SaveChangesAsync(cancellationToken);

            var targets = group
                .Where(p => string.IsNullOrWhiteSpace(p.StockCode) && !string.IsNullOrWhiteSpace(p.Barcode))
                .ToList();
            if (targets.Count == 0)
                continue;

            if (usedStockCodes.TryGetValue(code, out var existingHolders) && existingHolders.Count > 0)
                continue;

            var target = PickStockCodeTarget(targets);
            target.StockCode = code;
            if (!usedStockCodes.TryGetValue(code, out var holderSet))
            {
                holderSet = [];
                usedStockCodes[code] = holderSet;
            }
            holderSet.Add(target.Id);
            updated++;
            await db.SaveChangesAsync(cancellationToken);
        }

        return updated;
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

    private static void ApplyAbsorbedCodes(
        Product canonical,
        string? sku,
        string? stockCode,
        string? barcode,
        ISet<string> usedSkus,
        ISet<string> usedStockCodes)
    {
        if (string.IsNullOrWhiteSpace(canonical.Barcode) && !string.IsNullOrWhiteSpace(barcode))
            canonical.Barcode = barcode;

        if (string.IsNullOrWhiteSpace(canonical.Sku) && !string.IsNullOrWhiteSpace(sku) && !usedSkus.Contains(sku))
        {
            canonical.Sku = sku;
            usedSkus.Add(sku);
        }

        if (string.IsNullOrWhiteSpace(canonical.StockCode) && !string.IsNullOrWhiteSpace(stockCode) && !usedStockCodes.Contains(stockCode))
        {
            canonical.StockCode = stockCode;
            usedStockCodes.Add(stockCode);
        }
    }

    private static void AbsorbDuplicateInventory(IApplicationDbContext db, Product canonical, Product duplicate)
    {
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

    private static void ClearDuplicateIdentifiers(
        Product duplicate,
        ISet<string> usedSkus,
        ISet<string> usedStockCodes)
    {
        if (!string.IsNullOrWhiteSpace(duplicate.Sku))
            usedSkus.Remove(duplicate.Sku.Trim());
        if (!string.IsNullOrWhiteSpace(duplicate.StockCode))
            usedStockCodes.Remove(duplicate.StockCode.Trim());

        duplicate.StockCode = null;
        duplicate.Sku = null;
        duplicate.Barcode = null;
    }

    private static async Task ReassignProductReferencesAsync(
        IApplicationDbContext db,
        Guid fromProductId,
        Guid toProductId,
        CancellationToken cancellationToken)
    {
        if (await TryExecuteUpdateAsync(db, fromProductId, toProductId, cancellationToken))
            return;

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

    private static async Task<bool> TryExecuteUpdateAsync(
        IApplicationDbContext db,
        Guid fromProductId,
        Guid toProductId,
        CancellationToken cancellationToken)
    {
        if (db is not DbContext context || !context.Database.IsRelational())
            return false;

        try
        {
            await db.CartItems
                .Where(i => i.ProductId == fromProductId)
                .ExecuteUpdateAsync(s => s.SetProperty(i => i.ProductId, toProductId), cancellationToken);

            await db.WishlistItems
                .Where(i => i.ProductId == fromProductId)
                .ExecuteUpdateAsync(s => s.SetProperty(i => i.ProductId, toProductId), cancellationToken);

            await db.OrderItems
                .Where(i => i.ProductId == fromProductId)
                .ExecuteUpdateAsync(s => s.SetProperty(i => i.ProductId, toProductId), cancellationToken);

            await db.PickupVisitItems
                .Where(i => i.ProductId == fromProductId)
                .ExecuteUpdateAsync(s => s.SetProperty(i => i.ProductId, toProductId), cancellationToken);

            await db.SaleEvents
                .Where(i => i.ProductId == fromProductId)
                .ExecuteUpdateAsync(s => s.SetProperty(i => i.ProductId, toProductId), cancellationToken);

            await db.StockReceipts
                .Where(i => i.ProductId == fromProductId)
                .ExecuteUpdateAsync(s => s.SetProperty(i => i.ProductId, toProductId), cancellationToken);

            return true;
        }
        catch (NotSupportedException)
        {
            return false;
        }
    }
}
