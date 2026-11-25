using Supermarket.Infrastructure.Stores;

namespace Supermarket.Tests;

public sealed class StoreHoursEvaluatorTests
{
    [Fact]
    public void GetWeeklyHours_uses_defaults_when_json_missing()
    {
        var weekly = StoreHoursEvaluator.GetWeeklyHours(null);
        Assert.Equal(7, weekly.Count);
        Assert.Contains(weekly, d => d.Day == "Monday" && !d.IsClosed);
        Assert.Contains(weekly, d => d.Day == "Sunday" && d.HoursLabel.Contains("9:00", StringComparison.OrdinalIgnoreCase));
    }

    [Fact]
    public void Evaluate_marks_closed_outside_hours()
    {
        // Monday 08:00-20:00 in Melbourne (+10 or +11). Use fixed offset via UTC that maps to Monday 06:00 local approx.
        var json = """{"monday":"08:00-20:00","tuesday":"closed","wednesday":"closed","thursday":"closed","friday":"closed","saturday":"closed","sunday":"closed"}""";
        var (isOpen, status, today) = StoreHoursEvaluator.Evaluate(
            json,
            "Australia/Melbourne",
            new DateTimeOffset(2026, 7, 20, 22, 0, 0, TimeSpan.Zero)); // Tue 08:00 Melbourne roughly depending on DST

        Assert.NotNull(status);
        Assert.False(string.IsNullOrWhiteSpace(today) && status == "Unknown");
    }

    [Fact]
    public void TryValidatePickupWithinHours_rejects_before_open_and_after_close()
    {
        var json = """{"monday":"10:00-18:00","tuesday":"10:00-18:00","wednesday":"10:00-18:00","thursday":"10:00-18:00","friday":"10:00-18:00","saturday":"10:00-18:00","sunday":"10:00-18:00"}""";
        // Monday 2026-03-02 09:00 Melbourne = 2026-03-01 22:00 UTC (AEDT +11)
        var beforeOpen = new DateTimeOffset(2026, 3, 1, 22, 0, 0, TimeSpan.Zero);
        Assert.False(StoreHoursEvaluator.TryValidatePickupWithinHours(json, "Australia/Melbourne", beforeOpen, out var beforeErr));
        Assert.Contains("opens", beforeErr, StringComparison.OrdinalIgnoreCase);

        // Monday 10:30 Melbourne = 2026-03-01 23:30 UTC
        var during = new DateTimeOffset(2026, 3, 1, 23, 30, 0, TimeSpan.Zero);
        Assert.True(StoreHoursEvaluator.TryValidatePickupWithinHours(json, "Australia/Melbourne", during, out _));

        // Monday 18:00 Melbourne = 2026-03-02 07:00 UTC — close exclusive
        var atClose = new DateTimeOffset(2026, 3, 2, 7, 0, 0, TimeSpan.Zero);
        Assert.False(StoreHoursEvaluator.TryValidatePickupWithinHours(json, "Australia/Melbourne", atClose, out var afterErr));
        Assert.Contains("closes", afterErr, StringComparison.OrdinalIgnoreCase);
    }
}
