using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Supermarket.Application.Inventory.Validation;
using Supermarket.Domain.Entities;
using Supermarket.Domain.Enums;
using Supermarket.Infrastructure.Auth;
using Supermarket.Infrastructure.Inventory;

namespace Supermarket.Tests;

public sealed class OwnerInventoryAlertTests
{
    [Fact]
    public async Task Creates_Expiry_And_LowStock_Alerts_With_Email()
    {
        await using var db = TestDbFactory.Create();

        var owner = new User
        {
            Email = "owner-alerts@test.com",
            PasswordHash = "x",
            FullName = "Owner",
            Role = UserRole.Owner,
            IsActive = true
        };
        var store = new Store { OwnerId = owner.Id, Name = "Main", IsActive = true };
        var expiringProduct = new Product { StoreId = store.Id, Name = "Yogurt", Category = "Dairy", UnitPrice = 4m, IsActive = true };
        var lowProduct = new Product { StoreId = store.Id, Name = "Rice", Category = "Grocery", UnitPrice = 12m, IsActive = true };

        db.Users.Add(owner);
        db.Stores.Add(store);
        db.Products.AddRange(expiringProduct, lowProduct);
        db.Inventory.AddRange(
            new InventoryItem
            {
                ProductId = expiringProduct.Id,
                Quantity = 8,
                ReservedQuantity = 0,
                ExpiryDate = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(10)),
                NeedsOwnerExpiry = false
            },
            new InventoryItem
            {
                ProductId = lowProduct.Id,
                Quantity = 3,
                ReservedQuantity = 0,
                ExpiryDate = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(60)),
                NeedsOwnerExpiry = false
            });
        await db.SaveChangesAsync();

        var email = new FakeEmailSender();
        var scope = new StoreScopeService(db, new FakeCurrentUser(owner.Id, UserRole.Owner));
        var service = new InventoryService(
            db,
            scope,
            new FakeCurrentUser(owner.Id, UserRole.Owner),
            new SetExpiryBySkuRequestValidator(),
            new SetExpiryByBarcodeRequestValidator(),
            new ReceiveStockByBarcodeRequestValidator(),
            new ReceiveStockBatchRequestValidator(),
            new OwnerProductCatalogService(db, scope),
            new FakeWooCommerceIntegrationService(),
            email,
            NullLogger<InventoryService>.Instance);

        var result = await service.ProcessOwnerInventoryAlertsAsync();

        Assert.Equal(1, result.ExpiryAlertsCreated);
        Assert.Equal(1, result.LowStockAlertsCreated);
        Assert.Single(email.Sent);
        Assert.Equal("owner-alerts@test.com", email.Sent[0].To);
        Assert.Contains("Yogurt", email.Sent[0].Body);
        Assert.Contains("Rice", email.Sent[0].Body);

        var notifications = await db.Notifications.Where(n => n.UserId == owner.Id).ToListAsync();
        Assert.Equal(2, notifications.Count);
        Assert.Contains(notifications, n => n.Type == NotificationType.ExpiryAlert);
        Assert.Contains(notifications, n => n.Type == NotificationType.LowStock);
    }

    [Fact]
    public async Task Does_Not_Duplicate_Expiry_Alert_Within_Dedupe_Window()
    {
        await using var db = TestDbFactory.Create();

        var owner = new User
        {
            Email = "owner2-alerts@test.com",
            PasswordHash = "x",
            FullName = "Owner",
            Role = UserRole.Owner,
            IsActive = true
        };
        var store = new Store { OwnerId = owner.Id, Name = "Main", IsActive = true };
        var product = new Product { StoreId = store.Id, Name = "Milk", Category = "Dairy", UnitPrice = 5m, IsActive = true };
        var lot = new InventoryItem
        {
            ProductId = product.Id,
            Quantity = 6,
            ReservedQuantity = 0,
            ExpiryDate = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(5)),
            NeedsOwnerExpiry = false
        };

        db.Users.Add(owner);
        db.Stores.Add(store);
        db.Products.Add(product);
        db.Inventory.Add(lot);
        await db.SaveChangesAsync();

        var email = new FakeEmailSender();
        var scope = new StoreScopeService(db, new FakeCurrentUser(owner.Id, UserRole.Owner));
        var service = new InventoryService(
            db,
            scope,
            new FakeCurrentUser(owner.Id, UserRole.Owner),
            new SetExpiryBySkuRequestValidator(),
            new SetExpiryByBarcodeRequestValidator(),
            new ReceiveStockByBarcodeRequestValidator(),
            new ReceiveStockBatchRequestValidator(),
            new OwnerProductCatalogService(db, scope),
            new FakeWooCommerceIntegrationService(),
            email,
            NullLogger<InventoryService>.Instance);

        var first = await service.CreateExpiryAlertsAsync();
        var second = await service.CreateExpiryAlertsAsync();

        Assert.Equal(1, first);
        Assert.Equal(0, second);
        Assert.Single(email.Sent);
    }
}
