using Microsoft.EntityFrameworkCore;
using Supermarket.Application.Pos.Models;
using Supermarket.Domain.Entities;
using Supermarket.Domain.Enums;
using Supermarket.Infrastructure.Pos;

namespace Supermarket.Tests;

public sealed class OwnerSalesCsvImportTests
{
    [Fact]
    public async Task Imports_Rows_In_Range_By_Sku()
    {
        await using var db = TestDbFactory.Create();

        var owner = new User { Email = "sales@test.com", PasswordHash = "x", FullName = "Owner", Role = UserRole.Owner, IsActive = true };
        var store = new Store { OwnerId = owner.Id, Name = "Ashok Bombay", IsActive = true };
        var product = new Product { StoreId = store.Id, Sku = "1019", Name = "Peanuts", Category = "Nuts", UnitPrice = 5.99m, IsActive = true };

        db.Users.Add(owner);
        db.Stores.Add(store);
        db.Products.Add(product);
        await db.SaveChangesAsync();

        var csv = """
            Sku,Quantity,UnitPrice,SoldAt
            1019,3,5.99,2026-03-15T10:00:00Z
            1019,2,5.99,2026-04-01T12:00:00Z
            1019,1,5.99,2026-06-01T08:00:00Z
            """;

        var service = new PosIntegrationService(db, Microsoft.Extensions.Options.Options.Create(new PosSyncOptions()), Microsoft.Extensions.Logging.Abstractions.NullLogger<PosIntegrationService>.Instance);
        var from = new DateTime(2026, 3, 1, 0, 0, 0, DateTimeKind.Utc);
        var to = new DateTime(2026, 4, 30, 23, 59, 59, DateTimeKind.Utc);

        await using var stream = new MemoryStream(System.Text.Encoding.UTF8.GetBytes(csv));
        var result = await service.ImportOwnerSalesCsvBySkuAsync(store.Id, stream, new OwnerSalesCsvImportOptions(from, to));

        Assert.Equal(2, result.ImportedRows);
        Assert.Equal(0, result.FailedRows);
        Assert.Equal(1, result.SkippedOutOfRange);

        var sales = await db.SaleEvents.Where(s => s.StoreId == store.Id).ToListAsync();
        Assert.Equal(2, sales.Count);
        Assert.All(sales, s => Assert.Equal("owner-csv", s.Source));
    }

    [Fact]
    public async Task Skips_Unknown_Sku_Without_Failing()
    {
        await using var db = TestDbFactory.Create();

        var owner = new User { Email = "sales4@test.com", PasswordHash = "x", FullName = "Owner", Role = UserRole.Owner, IsActive = true };
        var store = new Store { OwnerId = owner.Id, Name = "Ashok Bombay", IsActive = true };
        var product = new Product { StoreId = store.Id, Sku = "1019", Name = "Peanuts", Category = "Nuts", UnitPrice = 5.99m, IsActive = true };

        db.Users.Add(owner);
        db.Stores.Add(store);
        db.Products.Add(product);
        await db.SaveChangesAsync();

        var csv = """
            Sku,Quantity,UnitPrice,SoldAt
            1019,2,5.99,2026-03-15T10:00:00Z
            MISSING,1,1.00,2026-03-15T10:00:00Z
            """;

        var service = new PosIntegrationService(db, Microsoft.Extensions.Options.Options.Create(new PosSyncOptions()), Microsoft.Extensions.Logging.Abstractions.NullLogger<PosIntegrationService>.Instance);
        var from = new DateTime(2026, 3, 1, 0, 0, 0, DateTimeKind.Utc);
        var to = new DateTime(2026, 3, 31, 23, 59, 59, DateTimeKind.Utc);

        await using var stream = new MemoryStream(System.Text.Encoding.UTF8.GetBytes(csv));
        var result = await service.ImportOwnerSalesCsvBySkuAsync(store.Id, stream, new OwnerSalesCsvImportOptions(from, to));

        Assert.Equal(2, result.ImportedRows);
        Assert.Equal(0, result.FailedRows);
        Assert.Equal(1, result.ImportedUnmappedSku);
        Assert.Empty(result.Errors);

        var sales = await db.SaleEvents.Where(s => s.StoreId == store.Id).ToListAsync();
        Assert.Equal(2, sales.Count);
        Assert.Contains(sales, s => s.Sku == "MISSING" && s.ProductId is null);
    }

    [Fact]
    public async Task Imports_Export_Name_And_Category_For_Unmapped_Sku()
    {
        await using var db = TestDbFactory.Create();

        var owner = new User { Email = "sales5@test.com", PasswordHash = "x", FullName = "Owner", Role = UserRole.Owner, IsActive = true };
        var store = new Store { OwnerId = owner.Id, Name = "Ashok Bombay", IsActive = true };

        db.Users.Add(owner);
        db.Stores.Add(store);
        await db.SaveChangesAsync();

        var csv = """
            Sku,ProductName,Category,Quantity,UnitPrice,SoldAt
            0112,Basmati Rice 5kg,Rice,3,4.32,2026-03-15T10:00:00Z
            """;

        var service = new PosIntegrationService(db, Microsoft.Extensions.Options.Options.Create(new PosSyncOptions()), Microsoft.Extensions.Logging.Abstractions.NullLogger<PosIntegrationService>.Instance);
        var from = new DateTime(2026, 3, 1, 0, 0, 0, DateTimeKind.Utc);
        var to = new DateTime(2026, 3, 31, 23, 59, 59, DateTimeKind.Utc);

        await using var stream = new MemoryStream(System.Text.Encoding.UTF8.GetBytes(csv));
        var result = await service.ImportOwnerSalesCsvBySkuAsync(store.Id, stream, new OwnerSalesCsvImportOptions(from, to));

        Assert.Equal(1, result.ImportedRows);
        Assert.Equal(1, result.ImportedUnmappedSku);

        var sale = await db.SaleEvents.SingleAsync(s => s.StoreId == store.Id);
        Assert.Equal("Basmati Rice 5kg", sale.ProductName);
        Assert.Equal("Rice", sale.CategoryName);
        Assert.Null(sale.ProductId);
    }

    [Fact]
    public async Task Imports_Numeric_Sku_With_Leading_Zeros()
    {
        await using var db = TestDbFactory.Create();

        var owner = new User { Email = "sales3@test.com", PasswordHash = "x", FullName = "Owner", Role = UserRole.Owner, IsActive = true };
        var store = new Store { OwnerId = owner.Id, Name = "Ashok Bombay", IsActive = true };
        var product = new Product { StoreId = store.Id, Sku = "112", Name = "Item", Category = "G", UnitPrice = 4.32m, IsActive = true };

        db.Users.Add(owner);
        db.Stores.Add(store);
        db.Products.Add(product);
        await db.SaveChangesAsync();

        var csv = """
            Sku,Quantity,UnitPrice,SoldAt
            0112,3,4.32,2026-03-31T23:59:59Z
            """;

        var service = new PosIntegrationService(db, Microsoft.Extensions.Options.Options.Create(new PosSyncOptions()), Microsoft.Extensions.Logging.Abstractions.NullLogger<PosIntegrationService>.Instance);
        var from = new DateTime(2026, 3, 1, 0, 0, 0, DateTimeKind.Utc);
        var to = new DateTime(2026, 3, 31, 23, 59, 59, DateTimeKind.Utc);

        await using var stream = new MemoryStream(System.Text.Encoding.UTF8.GetBytes(csv));
        var result = await service.ImportOwnerSalesCsvBySkuAsync(store.Id, stream, new OwnerSalesCsvImportOptions(from, to));

        Assert.Equal(1, result.ImportedRows);
        Assert.Equal(0, result.FailedRows);
    }

    [Fact]
    public async Task ReplaceExisting_Removes_Prior_Owner_Csv_In_Range()
    {
        await using var db = TestDbFactory.Create();

        var owner = new User { Email = "sales2@test.com", PasswordHash = "x", FullName = "Owner", Role = UserRole.Owner, IsActive = true };
        var store = new Store { OwnerId = owner.Id, Name = "Store", IsActive = true };
        var product = new Product { StoreId = store.Id, Sku = "SKU1", Name = "Item", Category = "G", UnitPrice = 10m, IsActive = true };

        db.Users.Add(owner);
        db.Stores.Add(store);
        db.Products.Add(product);
        db.SaleEvents.Add(new SaleEvent
        {
            StoreId = store.Id,
            ProductId = product.Id,
            Quantity = 9,
            UnitPrice = 10m,
            SoldAtUtc = new DateTime(2026, 3, 10, 0, 0, 0, DateTimeKind.Utc),
            Source = "owner-csv",
            ExternalRef = "owner-csv:old"
        });
        await db.SaveChangesAsync();

        var csv = """
            Sku,Quantity,UnitPrice,SoldAt
            SKU1,2,10,2026-03-10T14:00:00Z
            """;

        var service = new PosIntegrationService(db, Microsoft.Extensions.Options.Options.Create(new PosSyncOptions()), Microsoft.Extensions.Logging.Abstractions.NullLogger<PosIntegrationService>.Instance);
        var from = new DateTime(2026, 3, 1, 0, 0, 0, DateTimeKind.Utc);
        var to = new DateTime(2026, 3, 31, 23, 59, 59, DateTimeKind.Utc);

        await using var stream = new MemoryStream(System.Text.Encoding.UTF8.GetBytes(csv));
        var result = await service.ImportOwnerSalesCsvBySkuAsync(store.Id, stream, new OwnerSalesCsvImportOptions(from, to, ReplaceExistingInRange: true));

        Assert.Equal(1, result.ImportedRows);
        Assert.Equal(1, result.ReplacedExistingRows);

        var sales = await db.SaleEvents.Where(s => s.StoreId == store.Id).ToListAsync();
        Assert.Single(sales);
        Assert.Equal(2, sales[0].Quantity);
    }

    [Fact]
    public async Task ReplaceExisting_Keeps_Prior_Sales_When_Nothing_Imports()
    {
        await using var db = TestDbFactory.Create();

        var owner = new User { Email = "sales5@test.com", PasswordHash = "x", FullName = "Owner", Role = UserRole.Owner, IsActive = true };
        var store = new Store { OwnerId = owner.Id, Name = "Store", IsActive = true };
        var product = new Product { StoreId = store.Id, Sku = "SKU1", Name = "Item", Category = "G", UnitPrice = 10m, IsActive = true };

        db.Users.Add(owner);
        db.Stores.Add(store);
        db.Products.Add(product);
        db.SaleEvents.Add(new SaleEvent
        {
            StoreId = store.Id,
            ProductId = product.Id,
            Quantity = 9,
            UnitPrice = 10m,
            SoldAtUtc = new DateTime(2026, 3, 10, 0, 0, 0, DateTimeKind.Utc),
            Source = "owner-csv",
            ExternalRef = "owner-csv:old"
        });
        await db.SaveChangesAsync();

        var csv = """
            Sku,Quantity,UnitPrice,SoldAt
            UNKNOWN,2,0,2026-03-10T14:00:00Z
            """;

        var service = new PosIntegrationService(db, Microsoft.Extensions.Options.Options.Create(new PosSyncOptions()), Microsoft.Extensions.Logging.Abstractions.NullLogger<PosIntegrationService>.Instance);
        var from = new DateTime(2026, 3, 1, 0, 0, 0, DateTimeKind.Utc);
        var to = new DateTime(2026, 3, 31, 23, 59, 59, DateTimeKind.Utc);

        await using var stream = new MemoryStream(System.Text.Encoding.UTF8.GetBytes(csv));
        var result = await service.ImportOwnerSalesCsvBySkuAsync(store.Id, stream, new OwnerSalesCsvImportOptions(from, to, ReplaceExistingInRange: true));

        Assert.Equal(0, result.ImportedRows);
        Assert.Equal(0, result.ReplacedExistingRows);
        Assert.Equal(1, result.FailedRows);

        var sales = await db.SaleEvents.Where(s => s.StoreId == store.Id).ToListAsync();
        Assert.Single(sales);
        Assert.Equal(9, sales[0].Quantity);
    }
}
