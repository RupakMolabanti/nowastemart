using Microsoft.EntityFrameworkCore;
using Supermarket.Application.Inventory.Models;
using Supermarket.Domain.Entities;
using Supermarket.Domain.Enums;
using Supermarket.Infrastructure.Auth;
using Supermarket.Infrastructure.Barcode;
using Supermarket.Infrastructure.Inventory;

namespace Supermarket.Tests;

public sealed class SimilarCatalogBarcodeTests
{
    [Fact]
    public async Task FindSimilarProducts_matches_catalog_without_barcode()
    {
        await using var db = TestDbFactory.Create();

        var owner = new User { Email = "sim@test.com", PasswordHash = "x", FullName = "O", Role = UserRole.Owner, IsActive = true };
        var store = new Store { OwnerId = owner.Id, Name = "S", IsActive = true };
        var product = new Product
        {
            StoreId = store.Id,
            Sku = "PARLE-01",
            Name = "AB Parle G",
            Category = "Biscuits",
            UnitPrice = 2.5m,
            IsActive = true
        };

        db.Users.Add(owner);
        db.Stores.Add(store);
        db.Products.Add(product);
        await db.SaveChangesAsync();

        var scope = new StoreScopeService(db, new FakeCurrentUser(owner.Id, UserRole.Owner));
        var catalog = new OwnerProductCatalogService(db, scope);

        var similar = await catalog.FindSimilarProductsAsync(store.Id, "Parle G");

        Assert.Contains(similar, p => p.Name == "AB Parle G");
    }

    [Fact]
    public async Task CreateProductFromBarcode_links_existing_when_sku_matches()
    {
        await using var db = TestDbFactory.Create();

        var owner = new User { Email = "link@test.com", PasswordHash = "x", FullName = "O", Role = UserRole.Owner, IsActive = true };
        var store = new Store { OwnerId = owner.Id, Name = "S", IsActive = true };
        var product = new Product
        {
            StoreId = store.Id,
            Sku = "PARLE-01",
            Name = "AB Parle G",
            Category = "Biscuits",
            UnitPrice = 2.5m,
            IsActive = true
        };

        db.Users.Add(owner);
        db.Stores.Add(store);
        db.Products.Add(product);
        await db.SaveChangesAsync();

        var scope = new StoreScopeService(db, new FakeCurrentUser(owner.Id, UserRole.Owner));
        var catalog = new OwnerProductCatalogService(db, scope);

        var result = await catalog.CreateProductFromBarcodeAsync(new CreateProductFromBarcodeRequest(
            store.Id,
            "8901234567890",
            "Parle G",
            "Biscuits & Cookies",
            2.8m,
            1.2m,
            StockTaxType.GstFree,
            "PARLE-01",
            5,
            DateOnly.FromDateTime(DateTime.UtcNow.AddDays(30))));

        Assert.Equal("AB Parle G", result.Name);
        Assert.Equal("8901234567890", result.Barcode);
        Assert.Equal(1, await db.Products.CountAsync(p => p.StoreId == store.Id));
    }
}
