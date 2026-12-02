using Microsoft.EntityFrameworkCore;
using Supermarket.Application.Inventory.Models;
using Supermarket.Application.Inventory.Validation;
using Supermarket.Domain.Entities;
using Supermarket.Domain.Enums;
using Supermarket.Infrastructure.Auth;
using Supermarket.Infrastructure.Inventory;

namespace Supermarket.Tests;

public sealed class ImportBuyHistoryBatchTests
{
    [Fact]
    public async Task Import_writes_receipts_without_increasing_stock()
    {
        await using var db = TestDbFactory.Create();

        var owner = new User
        {
            Email = "absupermarket198@gmail.com",
            PasswordHash = "x",
            FullName = "AB Owner",
            Role = UserRole.Owner,
            IsActive = true
        };
        var store = new Store { OwnerId = owner.Id, Name = "AB Supermarket", IsActive = true };
        var product = new Product
        {
            StoreId = store.Id,
            Sku = "CARD-1",
            Barcode = "8901030865125",
            Name = "Cardamom 50g",
            Category = "Spices",
            UnitPrice = 4.5m,
            IsActive = true
        };
        var admin = new User
        {
            Email = "admin@test.com",
            PasswordHash = "x",
            FullName = "Admin",
            Role = UserRole.Admin,
            IsActive = true
        };

        db.Users.AddRange(owner, admin);
        db.Stores.Add(store);
        db.Products.Add(product);
        db.Inventory.Add(new InventoryItem
        {
            ProductId = product.Id,
            Quantity = 7,
            ReservedQuantity = 0,
            ExpiryDate = DateOnly.FromDateTime(DateTime.UtcNow.AddMonths(6)),
            LotNumber = "OWNER",
            DiscountPercent = 0m,
            DiscountedUnitPrice = 4.5m
        });
        await db.SaveChangesAsync();

        var service = InventoryServiceTestFactory.Create(db, admin.Id, UserRole.Admin);

        var result = await service.ImportBuyHistoryBatchAsync(new ImportBuyHistoryBatchRequest(
            [
                new ImportBuyHistoryLineRequest(
                    "Cardamom 50g",
                    24,
                    2.10m,
                    Barcode: "8901030865125",
                    SupplierName: "Metcash")
            ],
            OwnerEmail: "absupermarket198@gmail.com",
            SupplierName: "Metcash",
            InvoiceNumber: "INV-1001"));

        Assert.Empty(result.Errors);
        Assert.Equal(1, result.SavedLines);
        Assert.Equal(0, result.CreatedProducts);
        Assert.Equal(7, await db.Inventory.Where(i => i.ProductId == product.Id).SumAsync(i => i.Quantity));

        var receipt = await db.StockReceipts.SingleAsync();
        Assert.Null(receipt.InventoryItemId);
        Assert.Equal("Metcash", receipt.SupplierName);
        Assert.Equal(2.10m, receipt.UnitCostPrice);
        Assert.Equal(24, receipt.Quantity);
        Assert.Equal("INV-1001", receipt.InvoiceNumber);
        Assert.True(await db.StoreSuppliers.AnyAsync(s => s.StoreId == store.Id && s.Name == "Metcash"));
    }

    [Fact]
    public async Task Import_creates_product_when_missing_without_inventory()
    {
        await using var db = TestDbFactory.Create();

        var owner = new User
        {
            Email = "owner@test.com",
            PasswordHash = "x",
            FullName = "O",
            Role = UserRole.Owner,
            IsActive = true
        };
        var store = new Store { OwnerId = owner.Id, Name = "S", IsActive = true };
        db.Users.Add(owner);
        db.Stores.Add(store);
        await db.SaveChangesAsync();

        var service = InventoryServiceTestFactory.Create(db, owner.Id, UserRole.Owner);

        var result = await service.ImportBuyHistoryBatchAsync(new ImportBuyHistoryBatchRequest(
            [
                new ImportBuyHistoryLineRequest(
                    "New Spice Mix",
                    10,
                    1.5m,
                    CreateIfMissing: true,
                    SupplierName: "Local Foods")
            ],
            StoreId: store.Id,
            SupplierName: "Local Foods"));

        Assert.Empty(result.Errors);
        Assert.Equal(1, result.SavedLines);
        Assert.Equal(1, result.CreatedProducts);
        Assert.Equal(0, await db.Inventory.CountAsync());
        Assert.Equal(1, await db.Products.CountAsync(p => p.StoreId == store.Id));
        Assert.Null((await db.StockReceipts.SingleAsync()).InventoryItemId);
    }
}

internal static class InventoryServiceTestFactory
{
    public static InventoryService Create(
        Application.Common.Interfaces.IApplicationDbContext db,
        Guid userId,
        UserRole role)
    {
        var current = new FakeCurrentUser(userId, role);
        var scope = new StoreScopeService(db, current);
        return new InventoryService(
            db,
            scope,
            current,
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
            Microsoft.Extensions.Logging.Abstractions.NullLogger<InventoryService>.Instance);
    }
}