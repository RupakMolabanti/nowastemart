using Supermarket.Domain.Entities;
using Supermarket.Domain.Enums;
using Supermarket.Infrastructure.Inventory;

namespace Supermarket.Tests;

public sealed class ClearExpiryDataTests
{
    [Fact]
    public async Task ClearAsync_resets_inventory_to_needs_owner_expiry()
    {
        await using var db = TestDbFactory.Create();

        var owner = new User { Email = "clear@test.com", PasswordHash = "x", FullName = "O", Role = UserRole.Owner, IsActive = true };
        var store = new Store { OwnerId = owner.Id, Name = "S", IsActive = true };
        var product = new Product
        {
            StoreId = store.Id,
            Name = "Milk",
            Category = "Dairy",
            UnitPrice = 5m,
            IsActive = true
        };

        db.Users.Add(owner);
        db.Stores.Add(store);
        db.Products.Add(product);
        db.Inventory.Add(new InventoryItem
        {
            ProductId = product.Id,
            Quantity = 10,
            ReservedQuantity = 0,
            ExpiryDate = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(3)),
            DiscountPercent = 30m,
            DiscountedUnitPrice = 3.5m,
            IsManualExpiryOverride = true,
            NeedsOwnerExpiry = false
        });
        await db.SaveChangesAsync();

        var result = await TestExpirySeeder.ClearAsync(db, store.Id);

        Assert.Equal(1, result.InventoryRowsReset);
        var row = db.Inventory.Single();
        Assert.True(row.NeedsOwnerExpiry);
        Assert.False(row.IsManualExpiryOverride);
        Assert.Equal(0m, row.DiscountPercent);
        Assert.Equal(5m, row.DiscountedUnitPrice);
    }
}
