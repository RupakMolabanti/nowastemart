using Microsoft.EntityFrameworkCore;
using Supermarket.Application.Analytics.Models;
using Supermarket.Application.Inventory.Validation;
using Supermarket.Domain.Entities;
using Supermarket.Domain.Enums;
using Supermarket.Infrastructure.Analytics;
using Supermarket.Infrastructure.Auth;
using Microsoft.Extensions.Logging.Abstractions;
using Supermarket.Infrastructure.Inventory;

namespace Supermarket.Tests;

public sealed class SlowMovingStockTests
{
    [Fact]
    public async Task Detects_Slow_Mover_When_Stock_High_And_No_Sales()
    {
        await using var db = TestDbFactory.Create();

        var owner = new User { Email = "owner@test.com", PasswordHash = "x", FullName = "Owner", Role = UserRole.Owner, IsActive = true };
        var store = new Store { OwnerId = owner.Id, Name = "Main", IsActive = true };
        var product = new Product { StoreId = store.Id, Name = "Parle-G", Category = "Snacks", UnitPrice = 5m, IsActive = true };
        var inventory = new InventoryItem
        {
            ProductId = product.Id,
            Quantity = 20,
            ReservedQuantity = 0,
            ExpiryDate = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(30)),
            DiscountPercent = 0,
            DiscountedUnitPrice = 5m
        };

        db.Users.Add(owner);
        db.Stores.Add(store);
        db.Products.Add(product);
        db.Inventory.Add(inventory);
        await db.SaveChangesAsync();

        var scope = new StoreScopeService(db, new FakeCurrentUser(owner.Id, UserRole.Owner));
        var service = new InventoryService(
            db,
            scope,
            new FakeCurrentUser(owner.Id, UserRole.Owner),
            new Supermarket.Application.Inventory.Validation.SetExpiryBySkuRequestValidator(),
            new Supermarket.Application.Inventory.Validation.SetExpiryByBarcodeRequestValidator(),
            new ReceiveStockByBarcodeRequestValidator(),
            new ReceiveStockBatchRequestValidator(),
            new OwnerProductCatalogService(db, scope),
            new FakeWooCommerceIntegrationService(),
            new FakeProductImageAutoFillService(),
            new FakeEmailSender(),
            new FakeStockWatchService(),
            new FakeImperfectSaleWatchService(),
            NullLogger<InventoryService>.Instance);

        var report = await service.GetSlowMovingReportAsync(store.Id, 14);

        Assert.Single(report.Items);
        Assert.Equal("Parle-G", report.Items[0].ProductName);
        Assert.Equal(0, report.Items[0].UnitsSoldInPeriod);
    }

    [Fact]
    public async Task Does_Not_Flag_Fast_Mover_With_Good_SellThrough()
    {
        await using var db = TestDbFactory.Create();

        var owner = new User { Email = "owner2@test.com", PasswordHash = "x", FullName = "Owner", Role = UserRole.Owner, IsActive = true };
        var store = new Store { OwnerId = owner.Id, Name = "Main", IsActive = true };
        var product = new Product { StoreId = store.Id, Name = "Milk", Category = "Dairy", UnitPrice = 10m, IsActive = true };
        var inventory = new InventoryItem
        {
            ProductId = product.Id,
            Quantity = 10,
            ReservedQuantity = 0,
            ExpiryDate = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(5)),
            DiscountPercent = 0,
            DiscountedUnitPrice = 10m
        };

        db.Users.Add(owner);
        db.Stores.Add(store);
        db.Products.Add(product);
        db.Inventory.Add(inventory);
        db.SaleEvents.Add(new SaleEvent
        {
            StoreId = store.Id,
            ProductId = product.Id,
            Quantity = 8,
            UnitPrice = 10m,
            SoldAtUtc = DateTime.UtcNow.AddDays(-2),
            Source = "pos"
        });
        await db.SaveChangesAsync();

        var scope = new StoreScopeService(db, new FakeCurrentUser(owner.Id, UserRole.Owner));
        var service = new InventoryService(
            db,
            scope,
            new FakeCurrentUser(owner.Id, UserRole.Owner),
            new Supermarket.Application.Inventory.Validation.SetExpiryBySkuRequestValidator(),
            new Supermarket.Application.Inventory.Validation.SetExpiryByBarcodeRequestValidator(),
            new ReceiveStockByBarcodeRequestValidator(),
            new ReceiveStockBatchRequestValidator(),
            new OwnerProductCatalogService(db, scope),
            new FakeWooCommerceIntegrationService(),
            new FakeProductImageAutoFillService(),
            new FakeEmailSender(),
            new FakeStockWatchService(),
            new FakeImperfectSaleWatchService(),
            NullLogger<InventoryService>.Instance);
        var report = await service.GetSlowMovingReportAsync(store.Id, 14);

        Assert.Empty(report.Items);
    }
}

public sealed class AnalyticsTrendsTests
{
    [Fact]
    public async Task Trends_Return_Daily_Hour_And_Season_Buckets()
    {
        await using var db = TestDbFactory.Create();

        var owner = new User { Email = "o@test.com", PasswordHash = "x", FullName = "O", Role = UserRole.Owner, IsActive = true };
        var store = new Store { OwnerId = owner.Id, Name = "S", IsActive = true };
        var product = new Product { StoreId = store.Id, Name = "Bread", Category = "Bakery", UnitPrice = 4m, IsActive = true };

        db.Users.Add(owner);
        db.Stores.Add(store);
        db.Products.Add(product);
        db.SaleEvents.AddRange(
            new SaleEvent { StoreId = store.Id, ProductId = product.Id, Quantity = 3, UnitPrice = 4m, SoldAtUtc = new DateTime(2026, 6, 1, 10, 0, 0, DateTimeKind.Utc), Source = "pos" },
            new SaleEvent { StoreId = store.Id, ProductId = product.Id, Quantity = 2, UnitPrice = 4m, SoldAtUtc = new DateTime(2026, 6, 2, 18, 0, 0, DateTimeKind.Utc), Source = "pos" });
        await db.SaveChangesAsync();

        var analytics = new AnalyticsService(db);
        var trends = await analytics.GetStoreTrendsAsync(
            store.Id,
            new DateTime(2026, 6, 1, 0, 0, 0, DateTimeKind.Utc),
            new DateTime(2026, 6, 30, 23, 59, 59, DateTimeKind.Utc));

        Assert.Equal(5, trends.TotalUnitsSold);
        Assert.Equal(20m, trends.TotalRevenue);
        Assert.Equal(2, trends.SalesByDay.Count);
        Assert.True(trends.SalesBySeason.ContainsKey("Summer"));
        Assert.Single(trends.SalesByCategory);
    }

    [Fact]
    public async Task Order_Suggestions_Use_Selected_Period()
    {
        await using var db = TestDbFactory.Create();

        var owner = new User { Email = "ord@test.com", PasswordHash = "x", FullName = "O", Role = UserRole.Owner, IsActive = true };
        var store = new Store { OwnerId = owner.Id, Name = "S", IsActive = true };
        var fast = new Product { StoreId = store.Id, Sku = "FAST", Name = "Fast Mover", Category = "G", UnitPrice = 5m, IsActive = true };
        var slow = new Product { StoreId = store.Id, Sku = "SLOW", Name = "Slow Mover", Category = "G", UnitPrice = 5m, IsActive = true };

        db.Users.Add(owner);
        db.Stores.Add(store);
        db.Products.AddRange(fast, slow);
        db.Inventory.Add(new InventoryItem
        {
            ProductId = fast.Id,
            Quantity = 2,
            ExpiryDate = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(30)),
            DiscountPercent = 0,
            DiscountedUnitPrice = 5m
        });
        db.Inventory.Add(new InventoryItem
        {
            ProductId = slow.Id,
            Quantity = 50,
            ExpiryDate = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(30)),
            DiscountPercent = 0,
            DiscountedUnitPrice = 5m
        });
        db.SaleEvents.Add(new SaleEvent
        {
            StoreId = store.Id,
            ProductId = fast.Id,
            Quantity = 20,
            UnitPrice = 5m,
            SoldAtUtc = new DateTime(2026, 6, 10, 12, 0, 0, DateTimeKind.Utc),
            Source = "owner-csv"
        });
        await db.SaveChangesAsync();

        var analytics = new AnalyticsService(db);
        var from = new DateTime(2026, 6, 1, 0, 0, 0, DateTimeKind.Utc);
        var to = new DateTime(2026, 6, 14, 23, 59, 59, DateTimeKind.Utc);
        var suggestions = await analytics.GetOrderSuggestionsAsync(store.Id, from, to);

        Assert.Equal(14, suggestions.PeriodDays);
        Assert.Contains(suggestions.OrderNow, x => x.Sku == "FAST" && x.SuggestedOrderQty == 18);
        Assert.Contains(suggestions.SkipForNow, x => x.Sku == "SLOW" && x.UnitsSoldInPeriod == 0);
    }

    [Fact]
    public async Task Trends_Include_Unmapped_Sku_Sales()
    {
        await using var db = TestDbFactory.Create();

        var owner = new User { Email = "o2@test.com", PasswordHash = "x", FullName = "O", Role = UserRole.Owner, IsActive = true };
        var store = new Store { OwnerId = owner.Id, Name = "S", IsActive = true };

        db.Users.Add(owner);
        db.Stores.Add(store);
        db.SaleEvents.Add(new SaleEvent
        {
            StoreId = store.Id,
            Sku = "0112",
            ProductName = "Basmati Rice 5kg",
            CategoryName = "Rice",
            Quantity = 3,
            UnitPrice = 4.32m,
            SoldAtUtc = new DateTime(2026, 3, 31, 10, 0, 0, DateTimeKind.Utc),
            Source = "owner-csv"
        });
        await db.SaveChangesAsync();

        var analytics = new AnalyticsService(db);
        var trends = await analytics.GetStoreTrendsAsync(
            store.Id,
            new DateTime(2026, 3, 1, 0, 0, 0, DateTimeKind.Utc),
            new DateTime(2026, 3, 31, 23, 59, 59, DateTimeKind.Utc));

        Assert.Equal(3, trends.TotalUnitsSold);
        Assert.Equal(12.96m, trends.TotalRevenue);
        Assert.Contains(trends.TopProducts, p => p.ProductName == "Basmati Rice 5kg");
        Assert.Contains(trends.SalesByCategory, c => c.Category == "Rice");
    }

    [Fact]
    public async Task Trends_Show_Product_Name_When_Category_Missing()
    {
        await using var db = TestDbFactory.Create();

        var owner = new User { Email = "o4@test.com", PasswordHash = "x", FullName = "O", Role = UserRole.Owner, IsActive = true };
        var store = new Store { OwnerId = owner.Id, Name = "S", IsActive = true };

        db.Users.Add(owner);
        db.Stores.Add(store);
        db.SaleEvents.Add(new SaleEvent
        {
            StoreId = store.Id,
            Sku = "0112",
            ProductName = "Basmati Rice 5kg",
            Quantity = 3,
            UnitPrice = 4.32m,
            SoldAtUtc = new DateTime(2026, 3, 31, 10, 0, 0, DateTimeKind.Utc),
            Source = "owner-csv"
        });
        await db.SaveChangesAsync();

        var analytics = new AnalyticsService(db);
        var trends = await analytics.GetStoreTrendsAsync(
            store.Id,
            new DateTime(2026, 3, 1, 0, 0, 0, DateTimeKind.Utc),
            new DateTime(2026, 3, 31, 23, 59, 59, DateTimeKind.Utc));

        Assert.Contains(trends.SalesByCategory, c => c.Category == "Basmati Rice 5kg (no category mentioned)");
    }

    [Fact]
    public async Task Trends_Resolve_Category_From_Catalog_By_Sku_When_Unmapped()
    {
        await using var db = TestDbFactory.Create();

        var owner = new User { Email = "o3@test.com", PasswordHash = "x", FullName = "O", Role = UserRole.Owner, IsActive = true };
        var store = new Store { OwnerId = owner.Id, Name = "S", IsActive = true };
        var product = new Product
        {
            StoreId = store.Id,
            Sku = "112",
            Name = "Catalog Basmati",
            Category = "Grains",
            UnitPrice = 4.32m,
            IsActive = true
        };

        db.Users.Add(owner);
        db.Stores.Add(store);
        db.Products.Add(product);
        db.SaleEvents.Add(new SaleEvent
        {
            StoreId = store.Id,
            Sku = "0112",
            Quantity = 5,
            UnitPrice = 4.32m,
            SoldAtUtc = new DateTime(2026, 3, 31, 10, 0, 0, DateTimeKind.Utc),
            Source = "owner-csv"
        });
        await db.SaveChangesAsync();

        var analytics = new AnalyticsService(db);
        var trends = await analytics.GetStoreTrendsAsync(
            store.Id,
            new DateTime(2026, 3, 1, 0, 0, 0, DateTimeKind.Utc),
            new DateTime(2026, 3, 31, 23, 59, 59, DateTimeKind.Utc));

        Assert.Contains(trends.TopProducts, p => p.ProductName == "Catalog Basmati");
        Assert.Contains(trends.SalesByCategory, c => c.Category == "Grains");
    }
}

public sealed class CatalogInsightsTests
{
    [Fact]
    public async Task Catalog_Insights_From_Inventory_Without_Sales()
    {
        await using var db = TestDbFactory.Create();

        var owner = new User { Email = "cat@test.com", PasswordHash = "x", FullName = "O", Role = UserRole.Owner, IsActive = true };
        var store = new Store { OwnerId = owner.Id, Name = "S", IsActive = true };
        var product = new Product { StoreId = store.Id, Sku = "A1", Name = "Apple", Category = "Produce", UnitPrice = 10m, IsActive = true };
        var inventory = new InventoryItem
        {
            ProductId = product.Id,
            Quantity = 25,
            ExpiryDate = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(5)),
            DiscountPercent = 0,
            DiscountedUnitPrice = 10m
        };

        db.Users.Add(owner);
        db.Stores.Add(store);
        db.Products.Add(product);
        db.Inventory.Add(inventory);
        await db.SaveChangesAsync();

        var analytics = new AnalyticsService(db);
        var insights = await analytics.GetCatalogInsightsAsync(store.Id);

        Assert.Equal(1, insights.TotalProducts);
        Assert.Equal(25, insights.TotalStockUnits);
        Assert.Equal(250m, insights.TotalRetailValue);
        Assert.Single(insights.StockByCategory);
        Assert.Single(insights.TopProductsByStock);
        Assert.True(insights.ExpiryBuckets["≤ 7 days"] > 0);
    }
}
