using Microsoft.EntityFrameworkCore;
using Supermarket.Domain.Entities;
using Supermarket.Domain.Enums;
using Supermarket.Infrastructure.Auth;
using Supermarket.Infrastructure.Inventory;

namespace Supermarket.Tests;

public sealed class CatalogDuplicateMergerTests
{
    [Fact]
    public async Task MergeByNormalizedName_merges_sku_and_barcode_rows_with_same_name()
    {
        await using var db = TestDbFactory.Create();

        var owner = new User { Email = "dup@test.com", PasswordHash = "x", FullName = "O", Role = UserRole.Owner, IsActive = true };
        var store = new Store { OwnerId = owner.Id, Name = "S", IsActive = true };

        var skuProduct = new Product
        {
            StoreId = store.Id,
            Sku = "SHARMA Y2",
            Name = "YOGHURT SHARMAS 2KG",
            Category = "Dairy",
            UnitPrice = 9.99m,
            IsActive = true
        };
        var barcodeProduct = new Product
        {
            StoreId = store.Id,
            Barcode = "9325420000036",
            Name = "YOGHURT SHARMAS 2KG",
            Category = "Dairy",
            UnitPrice = 9.99m,
            IsActive = true
        };

        db.Users.Add(owner);
        db.Stores.Add(store);
        db.Products.AddRange(skuProduct, barcodeProduct);
        db.Inventory.Add(new InventoryItem
        {
            ProductId = skuProduct.Id,
            Quantity = -3,
            ReservedQuantity = 0,
            ExpiryDate = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(30)),
            DiscountPercent = 0m,
            DiscountedUnitPrice = 9.99m,
            LotNumber = "WC-SYNC"
        });
        db.Inventory.Add(new InventoryItem
        {
            ProductId = barcodeProduct.Id,
            Quantity = 16,
            ReservedQuantity = 0,
            ExpiryDate = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(30)),
            DiscountPercent = 0m,
            DiscountedUnitPrice = 9.99m,
            LotNumber = "WC-SYNC"
        });
        await db.SaveChangesAsync();

        var result = await CatalogDuplicateMerger.MergeByNormalizedNameAsync(db, store.Id);

        Assert.Equal(1, result.MergedGroups);
        Assert.Equal(1, result.DeactivatedProducts);

        var active = await db.Products.Where(p => p.StoreId == store.Id && p.IsActive).ToListAsync();
        Assert.Single(active);
        Assert.Equal("9325420000036", active[0].Barcode);
        Assert.Equal("SHARMA Y2", active[0].Sku);
        Assert.Equal(13, await db.Inventory.Where(i => i.ProductId == active[0].Id).SumAsync(i => i.Quantity));
    }
}
