using Microsoft.EntityFrameworkCore;
using Supermarket.Application.Inventory.Models;
using Supermarket.Domain.Entities;
using Supermarket.Domain.Enums;
using Supermarket.Infrastructure.Auth;
using Supermarket.Infrastructure.Inventory;

namespace Supermarket.Tests;

public sealed class StockCodeMappingTests
{
    [Fact]
    public async Task ApplyStockCodeMapping_matches_products_by_name()
    {
        await using var db = TestDbFactory.Create();

        var owner = new User { Email = "stock-map@test.com", PasswordHash = "x", FullName = "O", Role = UserRole.Owner, IsActive = true };
        var store = new Store { OwnerId = owner.Id, Name = "S", IsActive = true };
        var milk = new Product
        {
            StoreId = store.Id,
            Name = "Full Cream Milk 2L",
            Category = "Dairy",
            Barcode = "9300633626211",
            UnitPrice = 4.5m,
            IsActive = true
        };

        db.Users.Add(owner);
        db.Stores.Add(store);
        db.Products.Add(milk);
        await db.SaveChangesAsync();

        var scope = new StoreScopeService(db, new FakeCurrentUser(owner.Id, UserRole.Owner));
        var service = new OwnerProductCatalogService(db, scope);

        var result = await service.ApplyStockCodeMappingAsync(
            new ApplyStockCodeMappingRequest(store.Id,
            [
                new StockCodeMappingLine("112", "Full Cream Milk 2L"),
                new StockCodeMappingLine("999", "Missing Product")
            ]));

        Assert.Equal(1, result.Updated);
        Assert.Equal(1, result.NotFound);
        Assert.Equal("112", (await db.Products.FindAsync(milk.Id))!.StockCode);
    }
}
