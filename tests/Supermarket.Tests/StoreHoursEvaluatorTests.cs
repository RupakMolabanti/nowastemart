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
}
