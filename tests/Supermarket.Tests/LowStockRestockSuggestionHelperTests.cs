using Supermarket.Application.Analytics;
using Supermarket.Domain.Entities;
using Supermarket.Infrastructure.Inventory;

namespace Supermarket.Tests;

public sealed class LowStockRestockSuggestionHelperTests
{
    [Theory]
    [InlineData("MDH Cardamom 50g", "cardamom")]
    [InlineData("Everest Kashmiri Chilli Powder", "kashmiri")]
    [InlineData("X Cardamom", "cardamom")]
    [InlineData("Tea", null)]
    public void DeriveCompareSearch_PicksMeaningfulToken(string name, string? expected)
    {
        Assert.Equal(expected, LowStockRestockSuggestionHelper.DeriveCompareSearch(name));
    }

    [Fact]
    public void BuildDetail_IncludesSameBrandAndCheaperAlternative()
    {
        var lowId = Guid.NewGuid();
        var cheapId = Guid.NewGuid();

        var compare = ProductSupplierCompareHelper.Resolve(
            "cardamom",
            [
                new ProductSupplierCompareHelper.ProductInput(lowId, "MDH Cardamom 50g", null, null, null, 3),
                new ProductSupplierCompareHelper.ProductInput(cheapId, "Y Cardamom 50g", null, null, null, 8),
            ],
            [
                Receipt(lowId, "Chetak", 4.50m),
                Receipt(cheapId, "Freshco", 3.50m),
            ]);

        var detail = LowStockRestockSuggestionHelper.BuildDetail(3, lowId, compare);

        Assert.Contains("3 unit(s) left", detail, StringComparison.Ordinal);
        Assert.Contains("Same: restock MDH Cardamom 50g from Chetak at 4.50 AUD avg", detail, StringComparison.Ordinal);
        Assert.Contains("Cheaper: Y Cardamom 50g from Freshco at 3.50 AUD avg", detail, StringComparison.Ordinal);
    }

    [Fact]
    public void BuildDetail_MarksSameAsCheapestWhenNoCheaperAlt()
    {
        var lowId = Guid.NewGuid();

        var compare = ProductSupplierCompareHelper.Resolve(
            "cardamom",
            [new ProductSupplierCompareHelper.ProductInput(lowId, "MDH Cardamom 50g", null, null, null, 2)],
            [Receipt(lowId, "Chetak", 4.50m)]);

        var detail = LowStockRestockSuggestionHelper.BuildDetail(2, lowId, compare);

        Assert.Contains("cheapest matched option", detail, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("Cheaper:", detail, StringComparison.Ordinal);
    }

    [Fact]
    public void DigestBody_PreservesMultiLineLowStockDetail()
    {
        var body = OwnerAnalyticsDigest.BuildBody("Morning",
        [
            new OwnerAnalyticsDigest.Line(
                Guid.NewGuid(),
                "MDH Cardamom 50g",
                "Chetak",
                "Low stock",
                "3 unit(s) left\n      Same: restock MDH Cardamom 50g from Chetak at 4.50 AUD avg.\n      Cheaper: Y Cardamom from Freshco at 3.50 AUD avg.")
        ]);

        Assert.Contains("Same: restock MDH Cardamom", body, StringComparison.Ordinal);
        Assert.Contains("Cheaper: Y Cardamom", body, StringComparison.Ordinal);
        Assert.Contains("same-brand restock price", body, StringComparison.OrdinalIgnoreCase);
    }

    private static StockReceipt Receipt(Guid productId, string supplier, decimal unitCost)
        => new()
        {
            Id = Guid.NewGuid(),
            StoreId = Guid.NewGuid(),
            ProductId = productId,
            InventoryItemId = Guid.NewGuid(),
            SupplierName = supplier,
            Quantity = 10,
            UnitCostPrice = unitCost,
            ExpiryDate = DateOnly.FromDateTime(DateTime.UtcNow.AddMonths(6)),
            ReceivedAtUtc = DateTime.UtcNow
        };
}