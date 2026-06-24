using Supermarket.Application.Analytics;
using Supermarket.Domain.Entities;

namespace Supermarket.Tests;

public sealed class RestockListSupplierHelperTests
{
    [Fact]
    public void Resolve_picks_supplier_with_lowest_full_list_total()
    {
        var storeId = Guid.NewGuid();
        var milk = Guid.NewGuid();
        var bread = Guid.NewGuid();

        var receipts = new[]
        {
            Receipt(storeId, milk, "Wholesale Co", 2.5m, 10),
            Receipt(storeId, milk, "Metro Foods", 2m, 10),
            Receipt(storeId, bread, "Wholesale Co", 1.8m, 10),
            Receipt(storeId, bread, "Metro Foods", 1.5m, 10),
        };

        var lines = new[]
        {
            new RestockListSupplierHelper.LineInput(milk, "Milk", 20),
            new RestockListSupplierHelper.LineInput(bread, "Bread", 10),
        };

        var result = RestockListSupplierHelper.Resolve(lines, receipts);

        Assert.Equal("Metro Foods", result.RecommendedSupplierName);
        Assert.Equal(55m, result.RecommendedTotalCost);
        Assert.Contains("full list", result.Summary, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public void Resolve_returns_null_recommendation_when_no_supplier_covers_full_list()
    {
        var storeId = Guid.NewGuid();
        var milk = Guid.NewGuid();
        var bread = Guid.NewGuid();

        var receipts = new[]
        {
            Receipt(storeId, milk, "Wholesale Co", 2m, 10),
            Receipt(storeId, bread, "Metro Foods", 1m, 10),
        };

        var lines = new[]
        {
            new RestockListSupplierHelper.LineInput(milk, "Milk", 5),
            new RestockListSupplierHelper.LineInput(bread, "Bread", 5),
        };

        var result = RestockListSupplierHelper.Resolve(lines, receipts);

        Assert.Null(result.RecommendedSupplierName);
        Assert.Contains("No single supplier", result.Summary);
        Assert.Equal(2, result.Quotes.Count);
    }

    [Fact]
    public void Resolve_returns_empty_when_no_supplier_history()
    {
        var productId = Guid.NewGuid();
        var lines = new[] { new RestockListSupplierHelper.LineInput(productId, "Milk", 5) };

        var result = RestockListSupplierHelper.Resolve(lines, Array.Empty<StockReceipt>());

        Assert.Null(result.RecommendedSupplierName);
        Assert.Empty(result.Quotes);
        Assert.Contains("No supplier purchase history", result.Summary);
    }

    private static StockReceipt Receipt(
        Guid storeId,
        Guid productId,
        string supplier,
        decimal unitCost,
        int qty) =>
        new()
        {
            StoreId = storeId,
            ProductId = productId,
            InventoryItemId = Guid.NewGuid(),
            SupplierName = supplier,
            UnitCostPrice = unitCost,
            Quantity = qty,
            ExpiryDate = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(30)),
            ReceivedAtUtc = DateTime.UtcNow,
        };
}
