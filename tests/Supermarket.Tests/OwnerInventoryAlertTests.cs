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
    public async Task Process_Sends_One_Digest_Email_Grouped_By_Supplier()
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
        var expiringLot = new InventoryItem
        {
            ProductId = expiringProduct.Id,
            Quantity = 8,
            ReservedQuantity = 0,
            ExpiryDate = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(10)),
            NeedsOwnerExpiry = false
        };
        var lowLot = new InventoryItem
        {
            ProductId = lowProduct.Id,
            Quantity = 3,
            ReservedQuantity = 0,
            ExpiryDate = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(60)),
            NeedsOwnerExpiry = false
        };

        db.Users.Add(owner);
        db.Stores.Add(store);
        db.Products.AddRange(expiringProduct, lowProduct);
        db.Inventory.AddRange(expiringLot, lowLot);
        db.StockReceipts.AddRange(
            new StockReceipt
            {
                StoreId = store.Id,
                ProductId = expiringProduct.Id,
                InventoryItemId = expiringLot.Id,
                SupplierName = "Dairy Co",
                Quantity = 8,
                UnitCostPrice = 2m,
                ExpiryDate = expiringLot.ExpiryDate,
                ReceivedAtUtc = DateTime.UtcNow.AddDays(-2)
            },
            new StockReceipt
            {
                StoreId = store.Id,
                ProductId = lowProduct.Id,
                InventoryItemId = lowLot.Id,
                SupplierName = "Grain Supply",
                Quantity = 3,
                UnitCostPrice = 8m,
                ExpiryDate = lowLot.ExpiryDate,
                ReceivedAtUtc = DateTime.UtcNow.AddDays(-1)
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
            new FakeProductImageAutoFillService(),
            email,
            new FakeStockWatchService(),
            new FakeImperfectSaleWatchService(),
            NullLogger<InventoryService>.Instance);

        var result = await service.ProcessOwnerInventoryAlertsAsync();

        Assert.Equal(1, result.ExpiryAlertsCreated);
        Assert.Equal(1, result.LowStockAlertsCreated);
        Assert.Single(email.Sent);
        Assert.Equal("owner-alerts@test.com", email.Sent[0].To);
        Assert.Contains("analytics", email.Sent[0].Subject, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("Dairy Co", email.Sent[0].Body);
        Assert.Contains("Grain Supply", email.Sent[0].Body);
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
            new FakeProductImageAutoFillService(),
            email,
            new FakeStockWatchService(),
            new FakeImperfectSaleWatchService(),
            NullLogger<InventoryService>.Instance);

        var first = await service.CreateExpiryAlertsAsync();
        var second = await service.CreateExpiryAlertsAsync();

        Assert.Equal(1, first);
        Assert.Equal(0, second);
        Assert.Empty(email.Sent);
    }

    [Fact]
    public async Task Unread_Expiry_Alert_Blocks_Repeat_After_Dedupe_Window()
    {
        await using var db = TestDbFactory.Create();
        var (owner, _, product) = SeedOwnerStoreProduct(db, "Milk");
        var lot = AddLot(db, product, quantity: 6, expiresInDays: 5);
        db.Notifications.Add(new Notification
        {
            UserId = owner.Id,
            Type = NotificationType.ExpiryAlert,
            Title = "Expiry alert",
            Message = $"[inventory:{lot.Id}] Milk expires soon.",
            CreatedAtUtc = DateTime.UtcNow.AddDays(-3)
        });
        await db.SaveChangesAsync();

        var created = await CreateService(db, owner).CreateExpiryAlertsAsync();

        Assert.Equal(0, created);
    }

    [Fact]
    public async Task Expired_Lots_Do_Not_Get_Expiry_Alerts()
    {
        await using var db = TestDbFactory.Create();
        var (owner, _, product) = SeedOwnerStoreProduct(db, "Bread");
        AddLot(db, product, quantity: 6, expiresInDays: -2);
        await db.SaveChangesAsync();

        var created = await CreateService(db, owner).CreateExpiryAlertsAsync();

        Assert.Equal(0, created);
    }

    [Fact]
    public async Task Process_Clears_Duplicate_And_Stale_Alerts()
    {
        await using var db = TestDbFactory.Create();
        var (owner, _, product) = SeedOwnerStoreProduct(db, "Rice");
        AddLot(db, product, quantity: 3, expiresInDays: 60);
        var (_, _, restocked) = SeedOwnerStoreProduct(db, "Pasta", owner);
        AddLot(db, restocked, quantity: 40, expiresInDays: 60);
        var (_, _, expiredProduct) = SeedOwnerStoreProduct(db, "Cream", owner);
        var expiredLot = AddLot(db, expiredProduct, quantity: 20, expiresInDays: -1);

        Notification Alert(NotificationType type, string message, int daysAgo) => new()
        {
            UserId = owner.Id,
            Type = type,
            Title = "Alert",
            Message = message,
            CreatedAtUtc = DateTime.UtcNow.AddDays(-daysAgo)
        };

        var oldDuplicate = Alert(NotificationType.LowStock, $"[product:{product.Id}] Rice: only 3 left.", 2);
        var latest = Alert(NotificationType.LowStock, $"[product:{product.Id}] Rice: only 3 left.", 1);
        var restockedAlert = Alert(NotificationType.LowStock, $"[product:{restocked.Id}] Pasta: only 2 left.", 1);
        var expiredAlert = Alert(NotificationType.ExpiryAlert, $"[inventory:{expiredLot.Id}] Cream expires soon.", 4);
        var pastShelf = Alert(
            NotificationType.ShelfVacancyRisk,
            $"[product:{product.Id}][date:{DateTime.UtcNow.AddDays(-1):yyyy-MM-dd}] Rice may run out.",
            1);
        db.Notifications.AddRange(oldDuplicate, latest, restockedAlert, expiredAlert, pastShelf);
        await db.SaveChangesAsync();

        var result = await CreateService(db, owner).ProcessOwnerInventoryAlertsAsync();

        Assert.Equal(4, result.StaleAlertsCleared);
        Assert.Equal(0, result.LowStockAlertsCreated);
        var unread = await db.Notifications.Where(n => n.UserId == owner.Id && !n.IsRead).Select(n => n.Id).ToListAsync();
        Assert.Contains(latest.Id, unread);
        Assert.DoesNotContain(oldDuplicate.Id, unread);
        Assert.DoesNotContain(restockedAlert.Id, unread);
        Assert.DoesNotContain(expiredAlert.Id, unread);
        Assert.DoesNotContain(pastShelf.Id, unread);
    }

    private static (User Owner, Store Store, Product Product) SeedOwnerStoreProduct(
        TestApplicationDbContext db,
        string productName,
        User? existingOwner = null)
    {
        var owner = existingOwner ?? new User
        {
            Email = $"{Guid.NewGuid():N}@test.com",
            PasswordHash = "x",
            FullName = "Owner",
            Role = UserRole.Owner,
            IsActive = true
        };
        var store = new Store { OwnerId = owner.Id, Name = $"Store {productName}", IsActive = true };
        var product = new Product { StoreId = store.Id, Name = productName, Category = "Grocery", UnitPrice = 5m, IsActive = true };
        if (existingOwner is null)
            db.Users.Add(owner);
        db.Stores.Add(store);
        db.Products.Add(product);
        return (owner, store, product);
    }

    private static InventoryItem AddLot(TestApplicationDbContext db, Product product, int quantity, int expiresInDays)
    {
        var lot = new InventoryItem
        {
            ProductId = product.Id,
            Quantity = quantity,
            ReservedQuantity = 0,
            ExpiryDate = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(expiresInDays)),
            NeedsOwnerExpiry = false
        };
        db.Inventory.Add(lot);
        return lot;
    }

    private static InventoryService CreateService(TestApplicationDbContext db, User owner)
    {
        var scope = new StoreScopeService(db, new FakeCurrentUser(owner.Id, UserRole.Owner));
        return new InventoryService(
            db,
            scope,
            new FakeCurrentUser(owner.Id, UserRole.Owner),
            new SetExpiryBySkuRequestValidator(),
            new SetExpiryByBarcodeRequestValidator(),
            new ReceiveStockByBarcodeRequestValidator(),
            new ReceiveStockBatchRequestValidator(),
            new OwnerProductCatalogService(db, scope),
            new FakeWooCommerceIntegrationService(),
            new FakeProductImageAutoFillService(),
            new FakeEmailSender(),
            new FakeStockWatchService(),
            new FakeImperfectSaleWatchService(),
            NullLogger<InventoryService>.Instance);
    }

    [Fact]
    public void Digest_Body_Groups_Lines_By_Supplier()
    {
        var body = OwnerAnalyticsDigest.BuildBody(
            "Morning",
            [
                new OwnerAnalyticsDigest.Line(Guid.NewGuid(), "Yogurt", "Dairy Co", "Expiry", "expires 2026-07-20"),
                new OwnerAnalyticsDigest.Line(Guid.NewGuid(), "Milk", "Dairy Co", "Low stock", "2 unit(s) left"),
                new OwnerAnalyticsDigest.Line(Guid.NewGuid(), "Rice", "Grain Supply", "Low stock", "3 unit(s) left"),
            ]);

        var dairyIndex = body.IndexOf("Dairy Co", StringComparison.Ordinal);
        var grainIndex = body.IndexOf("Grain Supply", StringComparison.Ordinal);
        Assert.True(dairyIndex >= 0);
        Assert.True(grainIndex >= 0);
        Assert.Contains("Yogurt", body);
        Assert.Contains("Rice", body);
    }
}
