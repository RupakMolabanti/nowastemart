using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Supermarket.Application.Inventory.Validation;
using Supermarket.Application.OwnerTasks.Models;
using Supermarket.Domain.Entities;
using Supermarket.Domain.Enums;
using Supermarket.Infrastructure.Auth;
using Supermarket.Infrastructure.Inventory;
using Supermarket.Infrastructure.OwnerTasks;

namespace Supermarket.Tests;

public sealed class OwnerTaskServiceTests
{
    [Fact]
    public async Task Owner_Can_Create_And_Complete_Task()
    {
        await using var db = TestDbFactory.Create();

        var owner = new User
        {
            Email = "owner-todo@test.com",
            PasswordHash = "x",
            FullName = "Owner",
            Role = UserRole.Owner,
            IsActive = true
        };
        var store = new Store { OwnerId = owner.Id, Name = "Main", IsActive = true };
        db.Users.Add(owner);
        db.Stores.Add(store);
        await db.SaveChangesAsync();

        var scope = new StoreScopeService(db, new FakeCurrentUser(owner.Id, UserRole.Owner));
        var service = new OwnerTaskService(db, scope);

        var created = await service.CreateAsync(new CreateOwnerTaskRequest
        {
            StoreId = store.Id,
            Title = "Restock milk shelf",
            Notes = "Check back aisle"
        });

        Assert.Equal("Restock milk shelf", created.Title);
        Assert.False(created.IsCompleted);

        var completed = await service.SetCompletedAsync(created.Id, true);
        Assert.True(completed.IsCompleted);
        Assert.NotNull(completed.CompletedAtUtc);

        var open = await service.ListAsync(store.Id);
        Assert.Empty(open);

        var all = await service.ListAsync(store.Id, includeCompleted: true);
        Assert.Single(all);
    }

    [Fact]
    public async Task Owner_Cannot_Access_Other_Store_Tasks()
    {
        await using var db = TestDbFactory.Create();

        var ownerA = new User { Email = "a-todo@test.com", PasswordHash = "x", FullName = "A", Role = UserRole.Owner, IsActive = true };
        var ownerB = new User { Email = "b-todo@test.com", PasswordHash = "x", FullName = "B", Role = UserRole.Owner, IsActive = true };
        var storeB = new Store { OwnerId = ownerB.Id, Name = "B Store", IsActive = true };
        db.Users.AddRange(ownerA, ownerB);
        db.Stores.Add(storeB);
        await db.SaveChangesAsync();

        var scope = new StoreScopeService(db, new FakeCurrentUser(ownerA.Id, UserRole.Owner));
        var service = new OwnerTaskService(db, scope);

        await Assert.ThrowsAsync<UnauthorizedAccessException>(() =>
            service.CreateAsync(new CreateOwnerTaskRequest { StoreId = storeB.Id, Title = "Hack" }));
    }
}

public sealed class ShelfVacancyAlertTests
{
    [Fact]
    public async Task Creates_Shelf_Vacancy_Alert_When_More_Than_7_Sold_Today()
    {
        await using var db = TestDbFactory.Create();

        var owner = new User
        {
            Email = "owner-shelf@test.com",
            PasswordHash = "x",
            FullName = "Owner",
            Role = UserRole.Owner,
            IsActive = true
        };
        var store = new Store { OwnerId = owner.Id, Name = "Main", IsActive = true };
        var product = new Product { StoreId = store.Id, Name = "Cola 600ml", Category = "Drinks", UnitPrice = 3m, IsActive = true };

        db.Users.Add(owner);
        db.Stores.Add(store);
        db.Products.Add(product);
        db.SaleEvents.AddRange(
            Enumerable.Range(0, 8).Select(_ => new SaleEvent
            {
                StoreId = store.Id,
                ProductId = product.Id,
                Sku = "COLA600",
                Quantity = 1,
                UnitPrice = 3m,
                SoldAtUtc = DateTime.UtcNow,
                Source = "pos-csv",
                ExternalRef = Guid.NewGuid().ToString("N")
            }));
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

        var created = await service.CreateShelfVacancyAlertsAsync();

        Assert.Equal(1, created);
        var notification = await db.Notifications.SingleAsync();
        Assert.Equal(NotificationType.ShelfVacancyRisk, notification.Type);
        Assert.Contains("Cola 600ml", notification.Message);
        Assert.Contains("8 sold today", notification.Message);
        Assert.Single(email.Sent);
    }

    [Fact]
    public async Task Does_Not_Duplicate_Shelf_Vacancy_Alert_For_Same_Product_And_Day()
    {
        await using var db = TestDbFactory.Create();

        var owner = new User
        {
            Email = "owner-shelf2@test.com",
            PasswordHash = "x",
            FullName = "Owner",
            Role = UserRole.Owner,
            IsActive = true
        };
        var store = new Store { OwnerId = owner.Id, Name = "Main", IsActive = true };
        var product = new Product { StoreId = store.Id, Name = "Bread", Category = "Bakery", UnitPrice = 4m, IsActive = true };

        db.Users.Add(owner);
        db.Stores.Add(store);
        db.Products.Add(product);
        db.SaleEvents.Add(new SaleEvent
        {
            StoreId = store.Id,
            ProductId = product.Id,
            Sku = "BREAD",
            Quantity = 10,
            UnitPrice = 4m,
            SoldAtUtc = DateTime.UtcNow,
            Source = "pos-csv",
            ExternalRef = "sale-1"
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

        Assert.Equal(1, await service.CreateShelfVacancyAlertsAsync());
        Assert.Equal(0, await service.CreateShelfVacancyAlertsAsync());
        Assert.Equal(1, await db.Notifications.CountAsync());
    }
}
