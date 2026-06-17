using Microsoft.EntityFrameworkCore;
using Supermarket.Domain.Entities;
using Supermarket.Domain.Enums;
using Supermarket.Infrastructure.Auth;
using Supermarket.Infrastructure.Inventory;

namespace Supermarket.Tests;

public sealed class ProductBarcodeLookupTests
{
    [Fact]
    public async Task GetProductByBarcode_finds_product_by_ean()
    {
        await using var db = TestDbFactory.Create();

        var owner = new User { Email = "ean@test.com", PasswordHash = "x", FullName = "O", Role = UserRole.Owner, IsActive = true };
        var store = new Store { OwnerId = owner.Id, Name = "S", IsActive = true };
        var product = new Product
        {
            StoreId = store.Id,
            Sku = "112",
            Barcode = "9300123456789",
            Name = "Scanned Item",
            Category = "Grocery",
            UnitPrice = 5m,
            IsActive = true
        };

        db.Users.Add(owner);
        db.Stores.Add(store);
        db.Products.Add(product);
        await db.SaveChangesAsync();

        var service = new OwnerProductCatalogService(
            db,
            new StoreScopeService(db, new FakeCurrentUser(owner.Id, UserRole.Owner)));
        var found = await service.GetProductByBarcodeAsync(store.Id, "9300123456789");

        Assert.NotNull(found);
        Assert.Equal("Scanned Item", found.Name);
        Assert.Equal("9300123456789", found.Barcode);
    }
}
