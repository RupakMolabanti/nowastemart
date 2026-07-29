using Supermarket.Application.Inventory;

namespace Supermarket.Tests;

public sealed class ExpiryAlertSavingsCalculatorTests
{
    [Fact]
    public void TryParseInventoryId_ReadsTag()
    {
        var id = Guid.Parse("aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee");
        var message = $"[inventory:{id}] Milk expires on 2026-08-01. Review discounts or promotions.";
        Assert.Equal(id, ExpiryAlertSavingsCalculator.TryParseInventoryId(message));
        Assert.Null(ExpiryAlertSavingsCalculator.TryParseInventoryId("no tag here"));
    }

    [Fact]
    public void Compute_CountsSaleAfterExpiryAlertUsingCost()
    {
        var lotId = Guid.NewGuid();
        var alertedAt = new DateTime(2026, 7, 1, 8, 0, 0, DateTimeKind.Utc);
        var soldAt = new DateTime(2026, 7, 5, 12, 0, 0, DateTimeKind.Utc);

        var alerts = ExpiryAlertSavingsCalculator.ParseEarliestAlerts(
        [
            new ExpiryAlertSavingsCalculator.AlertStamp(lotId, alertedAt)
        ]);

        var result = ExpiryAlertSavingsCalculator.Compute(
            [
                new ExpiryAlertSavingsCalculator.SoldLine(
                    lotId,
                    soldAt,
                    new DateOnly(2026, 7, 10),
                    Quantity: 4,
                    UnitPrice: 10m,
                    DiscountedUnitPrice: 7m,
                    UnitCostPrice: 5m,
                    DiscountPercent: 30m)
            ],
            alerts,
            warningDays: 14,
            lookbackStartUtc: new DateTime(2026, 6, 1, 0, 0, 0, DateTimeKind.Utc));

        Assert.Equal(20m, result.WasteAvoidedAud); // 4 × $5 cost
        Assert.Equal(4, result.UnitsSold);
        Assert.Equal(12m, result.CustomerDiscountAud); // 4 × ($10-$7)
        Assert.Equal(1, result.LinesCounted);
    }

    [Fact]
    public void Compute_IgnoresSaleBeforeAlertAndOutsideWindow()
    {
        var lotId = Guid.NewGuid();
        var alertedAt = new DateTime(2026, 7, 10, 8, 0, 0, DateTimeKind.Utc);

        var alerts = ExpiryAlertSavingsCalculator.ParseEarliestAlerts(
        [
            new ExpiryAlertSavingsCalculator.AlertStamp(lotId, alertedAt)
        ]);

        var result = ExpiryAlertSavingsCalculator.Compute(
            [
                // Sold before alert, far from expiry — should not count.
                new ExpiryAlertSavingsCalculator.SoldLine(
                    lotId,
                    new DateTime(2026, 7, 1, 12, 0, 0, DateTimeKind.Utc),
                    new DateOnly(2026, 9, 1),
                    2,
                    10m,
                    10m,
                    5m,
                    0m)
            ],
            alerts,
            warningDays: 14,
            lookbackStartUtc: new DateTime(2026, 6, 1, 0, 0, 0, DateTimeKind.Utc));

        Assert.Equal(0m, result.WasteAvoidedAud);
        Assert.Equal(0, result.UnitsSold);
    }

    [Fact]
    public void Compute_FallsBackToNearExpiryDiscountWithoutAlertHistory()
    {
        var result = ExpiryAlertSavingsCalculator.Compute(
            [
                new ExpiryAlertSavingsCalculator.SoldLine(
                    Guid.NewGuid(),
                    new DateTime(2026, 7, 20, 12, 0, 0, DateTimeKind.Utc),
                    new DateOnly(2026, 7, 22),
                    3,
                    12m,
                    6m,
                    null,
                    50m)
            ],
            new Dictionary<Guid, DateTime>(),
            warningDays: 14,
            lookbackStartUtc: new DateTime(2026, 7, 1, 0, 0, 0, DateTimeKind.Utc));

        Assert.Equal(36m, result.WasteAvoidedAud); // falls back to unit price × qty
        Assert.Equal(3, result.UnitsSold);
        Assert.Equal(18m, result.CustomerDiscountAud);
    }
}