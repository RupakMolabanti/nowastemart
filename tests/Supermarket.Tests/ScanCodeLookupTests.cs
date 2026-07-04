using Supermarket.Domain.Entities;
using Supermarket.Domain.Enums;
using Supermarket.Infrastructure.Auth;
using Supermarket.Infrastructure.Barcode;
using Supermarket.Infrastructure.Inventory;

namespace Supermarket.Tests;

public sealed class ScanCodeLookupTests
{
    [Fact]
    public async Task GetProductByScanCode_finds_woocommerce_sku_without_barcode()
    {
        await using var db = TestDbFactory.Create();

        var owner = new User { Email = "sku@test.com", PasswordHash = "x", FullName = "O", Role = UserRole.Owner, IsActive = true };
        var store = new Store { OwnerId = owner.Id, Name = "S", IsActive = true };
        var product = new Product
        {
            StoreId = store.Id,
            Sku = "SHARMA Y2",
            Name = "Yoghurt Sharma",
            Category = "Dairy",
            UnitPrice = 9.99m,
            IsActive = true
        };

        db.Users.Add(owner);
        db.Stores.Add(store);
        db.Products.Add(product);
        db.Inventory.Add(new InventoryItem
        {
            ProductId = product.Id,
            Quantity = -3,
            ReservedQuantity = 0,
            ExpiryDate = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(30)),
            DiscountPercent = 0m,
            DiscountedUnitPrice = 9.99m
        });
        await db.SaveChangesAsync();

        var service = new OwnerProductCatalogService(
            db,
            new StoreScopeService(db, new FakeCurrentUser(owner.Id, UserRole.Owner)));

        var found = await service.GetProductByScanCodeAsync(store.Id, "SHARMA Y2");

        Assert.NotNull(found);
        Assert.Equal("Yoghurt Sharma", found!.Name);
        Assert.Equal("SHARMA Y2", found.Sku);
        Assert.Equal(-3, found.StockOnHand);
    }

    [Fact]
    public async Task Resolve_treats_known_sku_as_catalog_not_new_product()
    {
        await using var db = TestDbFactory.Create();

        var owner = new User { Email = "sku2@test.com", PasswordHash = "x", FullName = "O", Role = UserRole.Owner, IsActive = true };
        var store = new Store { OwnerId = owner.Id, Name = "S", IsActive = true };
        var product = new Product
        {
            StoreId = store.Id,
            Sku = "SHARMA Y2",
            Name = "Yoghurt Sharma",
            Category = "Dairy",
            UnitPrice = 9.99m,
            IsActive = true
        };

        db.Users.Add(owner);
        db.Stores.Add(store);
        db.Products.Add(product);
        await db.SaveChangesAsync();

        var catalog = new OwnerProductCatalogService(
            db,
            new StoreScopeService(db, new FakeCurrentUser(owner.Id, UserRole.Owner)));

        var service = new BarcodeScanService(catalog, []);
        var result = await service.ResolveAsync(store.Id, "SHARMA Y2");

        Assert.Equal("catalog", result.Source);
        Assert.Equal("Yoghurt Sharma", result.Product?.Name);
        Assert.Contains("SKU", result.Message ?? "", StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task Resolve_unknown_text_is_not_found_not_new_product()
    {
        await using var db = TestDbFactory.Create();

        var owner = new User { Email = "sku3@test.com", PasswordHash = "x", FullName = "O", Role = UserRole.Owner, IsActive = true };
        var store = new Store { OwnerId = owner.Id, Name = "S", IsActive = true };

        db.Users.Add(owner);
        db.Stores.Add(store);
        await db.SaveChangesAsync();

        var catalog = new OwnerProductCatalogService(
            db,
            new StoreScopeService(db, new FakeCurrentUser(owner.Id, UserRole.Owner)));

        var service = new BarcodeScanService(catalog, []);
        var result = await service.ResolveAsync(store.Id, "NOT IN CATALOG");

        Assert.Equal("not_found", result.Source);
        Assert.Null(result.Product);
    }

    [Fact]
    public async Task Resolve_unknown_ean_is_new_product()
    {
        await using var db = TestDbFactory.Create();

        var owner = new User { Email = "sku4@test.com", PasswordHash = "x", FullName = "O", Role = UserRole.Owner, IsActive = true };
        var store = new Store { OwnerId = owner.Id, Name = "S", IsActive = true };

        db.Users.Add(owner);
        db.Stores.Add(store);
        await db.SaveChangesAsync();

        var catalog = new OwnerProductCatalogService(
            db,
            new StoreScopeService(db, new FakeCurrentUser(owner.Id, UserRole.Owner)));

        var service = new BarcodeScanService(catalog, []);
        var result = await service.ResolveAsync(store.Id, "8901234567890");

        Assert.Equal("new_product", result.Source);
        Assert.Null(result.Product);
    }
}
