using Supermarket.Application.Analytics;
using Supermarket.Domain.Entities;

namespace Supermarket.Tests;

public sealed class ProductSupplierCompareHelperTests
{
    [Fact]
    public void Resolve_ranks_cardamom_brands_by_cheapest_supplier_avg()
    {
        var storeId = Guid.NewGuid();
        var xId = Guid.NewGuid();
        var yId = Guid.NewGuid();
        var zId = Guid.NewGuid();

        var products = new[]
        {
            new ProductSupplierCompareHelper.ProductInput(xId, "X Cardamom 50g", null, null, "111", 5),
            new ProductSupplierCompareHelper.ProductInput(yId, "Y Cardamom 50g", null, null, "222", 2),
            new ProductSupplierCompareHelper.ProductInput(zId, "Z Cardamom 50g", null, null, "333", 8),
        };

        var receipts = new[]
        {
            Receipt(storeId, xId, "Supplier A", 4.50m),
            Receipt(storeId, yId, "Supplier B", 3.50m),
            Receipt(storeId, zId, "Supplier C", 4.00m),
        };

        var result = ProductSupplierCompareHelper.Resolve("cardamom", products, receipts);

        Assert.Equal(yId, result.CheapestProductId);
        Assert.Equal("Y Cardamom 50g", result.CheapestProductName);
        Assert.Equal("Supplier B", result.CheapestSupplier);
        Assert.Equal(3.50m, result.CheapestAvgUnitCost);
        Assert.Contains("Y Cardamom", result.Summary, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("Supplier B", result.Summary, StringComparison.OrdinalIgnoreCase);

        Assert.Equal(3, result.Matches.Count);
        Assert.Equal(yId, result.Matches[0].ProductId);
        Assert.Equal(zId, result.Matches[1].ProductId);
        Assert.Equal(xId, result.Matches[2].ProductId);
    }

    [Fact]
    public void Resolve_puts_products_without_buy_history_last()
    {
        var storeId = Guid.NewGuid();
        var knownId = Guid.NewGuid();
        var unknownId = Guid.NewGuid();

        var products = new[]
        {
            new ProductSupplierCompareHelper.ProductInput(unknownId, "Mystery Cardamom", null, null, null, 1),
            new ProductSupplierCompareHelper.ProductInput(knownId, "Known Cardamom", null, null, null, 3),
        };

        var receipts = new[]
        {
            Receipt(storeId, knownId, "Chetak", 2.25m),
        };

        var result = ProductSupplierCompareHelper.Resolve("cardamom", products, receipts);

        Assert.Equal(knownId, result.CheapestProductId);
        Assert.Equal(2, result.Matches.Count);
        Assert.Equal(knownId, result.Matches[0].ProductId);
        Assert.Equal(unknownId, result.Matches[1].ProductId);
        Assert.Null(result.Matches[1].AvgUnitCost);
        Assert.Contains("No buy history", result.Matches[1].SupplierReason);
    }

    [Fact]
    public void Resolve_handles_empty_catalog_matches()
    {
        var result = ProductSupplierCompareHelper.Resolve(
            "cardamom",
            Array.Empty<ProductSupplierCompareHelper.ProductInput>(),
            Array.Empty<StockReceipt>());

        Assert.Null(result.CheapestProductId);
        Assert.Empty(result.Matches);
        Assert.Contains("No catalog products", result.Summary, StringComparison.OrdinalIgnoreCase);
    }

    private static StockReceipt Receipt(Guid storeId, Guid productId, string supplier, decimal unitCost)
        => new()
        {
            Id = Guid.NewGuid(),
            StoreId = storeId,
            ProductId = productId,
            InventoryItemId = Guid.NewGuid(),
            SupplierName = supplier,
            Quantity = 10,
            UnitCostPrice = unitCost,
            ExpiryDate = DateOnly.FromDateTime(DateTime.UtcNow.AddMonths(6)),
            ReceivedAtUtc = DateTime.UtcNow
        };
}
