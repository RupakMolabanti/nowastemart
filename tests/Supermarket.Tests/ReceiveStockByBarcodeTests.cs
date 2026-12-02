using Microsoft.EntityFrameworkCore;
using Supermarket.Application.Inventory.Models;
using Supermarket.Application.Inventory.Validation;
using Supermarket.Domain.Entities;
using Supermarket.Domain.Enums;
using Supermarket.Infrastructure.Auth;
using Supermarket.Infrastructure.Inventory;

namespace Supermarket.Tests;

public sealed class ReceiveStockByBarcodeTests
{
    [Fact]
    public async Task Receive_adds_quantity_to_existing_stock()
    {
        await using var db = TestDbFactory.Create();

        var owner = new User { Email = "recv@test.com", PasswordHash = "x", FullName = "O", Role = UserRole.Owner, IsActive = true };
        var store = new Store { OwnerId = owner.Id, Name = "S", IsActive = true };
        var product = new Product
        {
            StoreId = store.Id,
            Sku = "PARLE-01",
            Barcode = "8901030865125",
            Name = "Parle-G Biscuit",
            Category = "Snacks",
            UnitPrice = 2.5m,
            IsActive = true
        };

        db.Users.Add(owner);
        db.Stores.Add(store);
        db.Products.Add(product);
        await db.SaveChangesAsync();
        db.Inventory.Add(new InventoryItem
        {
            ProductId = product.Id,
            Quantity = 5,
            ReservedQuantity = 0,
            ExpiryDate = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(60)),
            LotNumber = "OWNER",
            DiscountPercent = 0m,
            DiscountedUnitPrice = 2.5m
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

        var expiry = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(45));
        var result = await service.ReceiveStockByBarcodeAsync(new ReceiveStockByBarcodeRequest(
            store.Id,
            "8901030865125",
            "Parle-G Biscuit 200g",
            "PARLE-01",
            2.8m,
            1.5m,
            StockTaxType.Gst,
            5,
            expiry));

        Assert.Equal(5, result.PreviousOnHand);
        Assert.Equal(5, result.AddedQuantity);
        Assert.Equal(10, result.NewOnHand);
        Assert.Equal("Parle-G Biscuit 200g", (await db.Products.FindAsync(product.Id))!.Name);
        Assert.Equal(2.8m, (await db.Products.FindAsync(product.Id))!.UnitPrice);

        var onHand = await db.Inventory.Where(i => i.ProductId == product.Id).SumAsync(i => i.Quantity);
        Assert.Equal(10, onHand);

        var inventory = await db.Inventory
            .Where(i => i.ProductId == product.Id && i.ExpiryDate == expiry)
            .SingleAsync();
        Assert.Equal(1.5m, inventory.UnitCostPrice);
        Assert.Equal(StockTaxType.Gst, inventory.TaxType);
        Assert.Equal(7.5m, result.TotalCostPrice);

        var receipt = await db.StockReceipts.SingleAsync();
        Assert.Null(receipt.SupplierName);
    }

    [Fact]
    public async Task Receive_records_supplier_on_stock_receipt()
    {
        await using var db = TestDbFactory.Create();

        var owner = new User { Email = "recv-sup@test.com", PasswordHash = "x", FullName = "O", Role = UserRole.Owner, IsActive = true };
        var store = new Store { OwnerId = owner.Id, Name = "S", IsActive = true };
        var product = new Product
        {
            StoreId = store.Id,
            Sku = "PARLE-01",
            Barcode = "8901030865125",
            Name = "Parle-G Biscuit",
            Category = "Snacks",
            UnitPrice = 2.5m,
            IsActive = true
        };

        db.Users.Add(owner);
        db.Stores.Add(store);
        db.Products.Add(product);
        await db.SaveChangesAsync();
        db.Inventory.Add(new InventoryItem
        {
            ProductId = product.Id,
            Quantity = 5,
            ReservedQuantity = 0,
            ExpiryDate = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(60)),
            LotNumber = "OWNER",
            DiscountPercent = 0m,
            DiscountedUnitPrice = 2.5m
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

        var expiry = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(45));
        await service.ReceiveStockByBarcodeAsync(new ReceiveStockByBarcodeRequest(
            store.Id,
            "8901030865125",
            "Parle-G Biscuit 200g",
            "PARLE-01",
            2.8m,
            9m,
            StockTaxType.Gst,
            10,
            expiry,
            ProductId: product.Id,
            SupplierName: "Supplier B"));

        var receipt = await db.StockReceipts.SingleAsync();
        Assert.Equal("Supplier B", receipt.SupplierName);
        Assert.Equal(9m, receipt.UnitCostPrice);
        Assert.Equal(10, receipt.Quantity);
        Assert.Equal(product.Id, receipt.ProductId);
    }
}
