using Microsoft.EntityFrameworkCore;
using Supermarket.Application.Inventory.Models;
using Supermarket.Application.Inventory.Validation;
using Supermarket.Domain.Entities;
using Supermarket.Domain.Enums;
using Supermarket.Infrastructure.Auth;
using Supermarket.Infrastructure.Inventory;

namespace Supermarket.Tests;

public sealed class ReceiveStockBatchTests
{
    [Fact]
    public async Task ReceiveBatch_saves_all_lines_or_rolls_back()
    {
        await using var db = TestDbFactory.Create();

        var owner = new User { Email = "batch@test.com", PasswordHash = "x", FullName = "O", Role = UserRole.Owner, IsActive = true };
        var store = new Store { OwnerId = owner.Id, Name = "S", IsActive = true };
        var product = new Product
        {
            StoreId = store.Id,
            Sku = "ITEM-1",
            Barcode = "8901030865125",
            Name = "Item One",
            Category = "Grocery",
            UnitPrice = 2.5m,
            IsActive = true
        };

        db.Users.Add(owner);
        db.Stores.Add(store);
        db.Products.Add(product);
        await db.SaveChangesAsync();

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
            new FakeEmailSender(),
            new FakeStockWatchService(),
            new FakeImperfectSaleWatchService(),
            Microsoft.Extensions.Logging.Abstractions.NullLogger<InventoryService>.Instance);

        var expiry = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(30));
        var result = await service.ReceiveStockBatchAsync(new ReceiveStockBatchRequest(
            store.Id,
            [
                new ReceiveStockBatchLineRequest(
                    "8901030865125",
                    "Item One",
                    "ITEM-1",
                    null,
                    2.5m,
                    1.2m,
                    StockTaxType.Gst,
                    4,
                    expiry),
                new ReceiveStockBatchLineRequest(
                    "9300123456789",
                    "New Item",
                    "ITEM-2",
                    "General",
                    5m,
                    3m,
                    StockTaxType.GstFree,
                    2,
                    expiry,
                    CreateIfMissing: true)
            ]));

        Assert.Equal(2, result.SavedLines);
        Assert.Equal(2, await db.Products.CountAsync(p => p.StoreId == store.Id));
        Assert.Equal(6, await db.Inventory.SumAsync(i => i.Quantity));
    }

    [Fact]
    public async Task CreateIfMissing_adds_stock_when_the_barcode_already_exists()
    {
        await using var db = TestDbFactory.Create();

        var owner = new User { Email = "batch-barcode@test.com", PasswordHash = "x", FullName = "O", Role = UserRole.Owner, IsActive = true };
        var store = new Store { OwnerId = owner.Id, Name = "S", IsActive = true };
        var product = new Product
        {
            StoreId = store.Id,
            Sku = "ITEM-1",
            Barcode = "8901030865125",
            Name = "Item One",
            Category = "General",
            UnitPrice = 2.5m,
            IsActive = true
        };
        db.Users.Add(owner);
        db.Stores.Add(store);
        db.Products.Add(product);
        db.Inventory.Add(new InventoryItem
        {
            ProductId = product.Id,
            Quantity = 3,
            ExpiryDate = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(40)),
            LotNumber = "SEED"
        });
        await db.SaveChangesAsync();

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
            new FakeEmailSender(),
            new FakeStockWatchService(),
            new FakeImperfectSaleWatchService(),
            Microsoft.Extensions.Logging.Abstractions.NullLogger<InventoryService>.Instance);

        var expiry = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(30));
        var result = await service.ReceiveStockBatchAsync(new ReceiveStockBatchRequest(
            store.Id,
            [
                new ReceiveStockBatchLineRequest(
                    "8901030865125",
                    "Invoice name",
                    "ITEM-1",
                    "General",
                    2.5m,
                    1.2m,
                    StockTaxType.GstFree,
                    5,
                    expiry,
                    CreateIfMissing: true,
                    SupplierCode: "SUP-9")
            ],
            SupplierName: "Ashok"));

        Assert.Equal(1, result.SavedLines);
        Assert.Equal(1, await db.Products.CountAsync(p => p.StoreId == store.Id));
        Assert.Equal(8, await db.Inventory.Where(i => i.ProductId == product.Id).SumAsync(i => i.Quantity));
        var mapped = await db.SupplierProductCodes.SingleAsync();
        Assert.Equal("ashok", mapped.SupplierName);
        Assert.Equal("SUP-9", mapped.SupplierCode);
        Assert.Equal(product.Id, mapped.ProductId);
    }
}
