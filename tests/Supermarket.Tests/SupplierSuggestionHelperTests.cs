using Supermarket.Application.Analytics;
using Supermarket.Domain.Entities;

namespace Supermarket.Tests;

public sealed class SupplierSuggestionHelperTests
{
    [Fact]
    public void Resolve_picks_lowest_average_unit_cost()
    {
        var productId = Guid.NewGuid();
        var storeId = Guid.NewGuid();
        var receipts = new[]
        {
            Receipt(storeId, productId, "Supplier A", 10m, 10, DateTime.UtcNow.AddDays(-5)),
            Receipt(storeId, productId, "Supplier B", 9m, 10, DateTime.UtcNow.AddDays(-2)),
        };

        var suggestion = SupplierSuggestionHelper.Resolve(receipts);

        Assert.NotNull(suggestion);
        Assert.Equal("Supplier B", suggestion!.SupplierName);
        Assert.Equal(9m, suggestion.AvgUnitCost);
        Assert.Contains("Supplier A", suggestion.Reason);
    }

    [Fact]
    public void Resolve_ignores_receipts_without_supplier_name()
    {
        var productId = Guid.NewGuid();
        var storeId = Guid.NewGuid();
        var receipts = new[]
        {
            Receipt(storeId, productId, null, 5m, 5, DateTime.UtcNow),
            Receipt(storeId, productId, "   ", 4m, 5, DateTime.UtcNow),
        };

        Assert.Null(SupplierSuggestionHelper.Resolve(receipts));
    }

    [Fact]
    public void Resolve_returns_null_when_no_supplier_data()
    {
        Assert.Null(SupplierSuggestionHelper.Resolve(Array.Empty<StockReceipt>()));
    }

    private static StockReceipt Receipt(
        Guid storeId,
        Guid productId,
        string? supplier,
        decimal unitCost,
        int qty,
        DateTime receivedAtUtc) =>
        new()
        {
            StoreId = storeId,
            ProductId = productId,
            InventoryItemId = Guid.NewGuid(),
            SupplierName = supplier,
            UnitCostPrice = unitCost,
            Quantity = qty,
            ExpiryDate = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(30)),
            ReceivedAtUtc = receivedAtUtc,
        };
}
