using Microsoft.EntityFrameworkCore;
using Supermarket.Domain.Entities;
using Supermarket.Domain.Enums;
using Supermarket.Infrastructure.Auth;
using Supermarket.Infrastructure.Inventory;

namespace Supermarket.Tests;

public sealed class ProductSearchTests
{
    [Fact]
    public async Task Partial_Name_Search_Returns_All_Matching_Products()
    {
        await using var db = TestDbFactory.Create();

        var owner = new User
        {
            Email = "search-owner@test.com",
            PasswordHash = "x",
            FullName = "Owner",
            Role = UserRole.Owner,
            IsActive = true
        };
        var store = new Store { OwnerId = owner.Id, Name = "Main", IsActive = true };
        var a1 = new Product { StoreId = store.Id, Name = "a1", Category = "Dry", UnitPrice = 1m, IsActive = true };
        var a2 = new Product { StoreId = store.Id, Name = "a2", Category = "Dry", UnitPrice = 2m, IsActive = true };
        var a3 = new Product { StoreId = store.Id, Name = "a3", Category = "Dry", UnitPrice = 3m, IsActive = true };
        var milk = new Product { StoreId = store.Id, Name = "Milk 2L", Category = "Dairy", UnitPrice = 4m, IsActive = true };

        db.Users.Add(owner);
        db.Stores.Add(store);
        db.Products.AddRange(a1, a2, a3, milk);
        await db.SaveChangesAsync();

        var service = new OwnerProductCatalogService(db, new StoreScopeService(db, new FakeCurrentUser(owner.Id, UserRole.Owner)));

        var result = await service.ListProductsAsync(store.Id, "a", 1, 50);

        Assert.Equal(3, result.TotalCount);
        Assert.Contains(result.Items, i => i.Name == "a1");
        Assert.Contains(result.Items, i => i.Name == "a2");
        Assert.Contains(result.Items, i => i.Name == "a3");
        Assert.DoesNotContain(result.Items, i => i.Name == "Milk 2L");
    }

    [Fact]
    public async Task Clearance_Search_Uses_Full_Catalog_Not_Only_Damaged()
    {
        await using var db = TestDbFactory.Create();

        var owner = new User
        {
            Email = "clearance-search@test.com",
            PasswordHash = "x",
            FullName = "Owner",
            Role = UserRole.Owner,
            IsActive = true
        };
        var store = new Store { OwnerId = owner.Id, Name = "Main", IsActive = true };
        var a1 = new Product { StoreId = store.Id, Name = "a1", Category = "Dry", UnitPrice = 1m, IsActive = true };
        var a2 = new Product { StoreId = store.Id, Name = "a2", Category = "Dry", UnitPrice = 2m, IsActive = true };
        var damagedOnly = new Product { StoreId = store.Id, Name = "Broken mint", Category = "Dry", UnitPrice = 5m, IsActive = true };

        db.Users.Add(owner);
        db.Stores.Add(store);
        db.Products.AddRange(a1, a2, damagedOnly);
        db.Inventory.Add(new InventoryItem
        {
            ProductId = damagedOnly.Id,
            Quantity = 4,
            ExpiryDate = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(30)),
            IsDamaged = true
        });
        await db.SaveChangesAsync();

        var service = new OwnerProductCatalogService(db, new StoreScopeService(db, new FakeCurrentUser(owner.Id, UserRole.Owner)));

        var clearanceDefault = await service.ListProductsAsync(store.Id, null, 1, 50, clearanceOnly: true);
        Assert.Single(clearanceDefault.Items);
        Assert.Equal("Broken mint", clearanceDefault.Items[0].Name);

        var clearanceSearch = await service.ListProductsAsync(store.Id, "a", 1, 50, clearanceOnly: true);
        Assert.Equal(2, clearanceSearch.TotalCount);
        Assert.Contains(clearanceSearch.Items, i => i.Name == "a1");
        Assert.Contains(clearanceSearch.Items, i => i.Name == "a2");
    }

    [Fact]
    public async Task Missing_Image_Filter_Returns_Only_Products_Without_An_Image()
    {
        await using var db = TestDbFactory.Create();

        var owner = new User
        {
            Email = "missing-image@test.com",
            PasswordHash = "x",
            FullName = "Owner",
            Role = UserRole.Owner,
            IsActive = true
        };
        var store = new Store { OwnerId = owner.Id, Name = "Main", IsActive = true };
        var withImage = new Product
        {
            StoreId = store.Id,
            Name = "Milk",
            Category = "Dairy",
            UnitPrice = 4m,
            ImageUrl = "https://cdn.example/milk.jpg",
            IsActive = true
        };
        var noImage = new Product
        {
            StoreId = store.Id,
            Name = "Bread",
            Category = "Bakery",
            UnitPrice = 3m,
            ImageUrl = null,
            IsActive = true
        };
        var blankImage = new Product
        {
            StoreId = store.Id,
            Name = "Eggs",
            Category = "Dairy",
            UnitPrice = 5m,
            ImageUrl = "",
            IsActive = true
        };

        db.Users.Add(owner);
        db.Stores.Add(store);
        db.Products.AddRange(withImage, noImage, blankImage);
        await db.SaveChangesAsync();

        var service = new OwnerProductCatalogService(db, new StoreScopeService(db, new FakeCurrentUser(owner.Id, UserRole.Owner)));

        var result = await service.ListProductsAsync(store.Id, null, 1, 50, missingImageOnly: true);

        Assert.Equal(2, result.TotalCount);
        Assert.Contains(result.Items, i => i.Name == "Bread");
        Assert.Contains(result.Items, i => i.Name == "Eggs");
        Assert.DoesNotContain(result.Items, i => i.Name == "Milk");
    }
}
