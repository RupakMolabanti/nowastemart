using Supermarket.Application.Orders;

namespace Supermarket.Tests;

public sealed class DeliveryPromiseTests
{
    private static readonly TimeZoneInfo Melbourne = TimeZoneInfo.FindSystemTimeZoneById("Australia/Melbourne");

    [Fact]
    public void Order_before_the_cutoff_is_delivered_today()
    {
        var fourPm = new TimeSpan(16, 0, 0);
        var utcNow = TimeZoneInfo.ConvertTimeToUtc(new DateTime(2026, 10, 21, 15, 30, 0), Melbourne);

        var eta = DeliveryPromise.ResolveUtc(utcNow, "Australia/Melbourne", fourPm, 2);

        var local = TimeZoneInfo.ConvertTimeFromUtc(eta, Melbourne);
        Assert.Equal(new DateTime(2026, 10, 21, 16, 0, 0), local);
        Assert.Equal("Today by 4:00 PM", DeliveryPromise.Label(utcNow, "Australia/Melbourne", fourPm));
    }

    [Fact]
    public void Order_after_the_cutoff_is_delivered_tomorrow()
    {
        var fourPm = new TimeSpan(16, 0, 0);
        var utcNow = TimeZoneInfo.ConvertTimeToUtc(new DateTime(2026, 10, 21, 16, 5, 0), Melbourne);

        var eta = DeliveryPromise.ResolveUtc(utcNow, "Australia/Melbourne", fourPm, 2);

        var local = TimeZoneInfo.ConvertTimeFromUtc(eta, Melbourne);
        Assert.Equal(new DateTime(2026, 10, 22, 16, 0, 0), local);
        Assert.Equal("Tomorrow by 4:00 PM", DeliveryPromise.Label(utcNow, "Australia/Melbourne", fourPm));
    }

    [Fact]
    public void Missing_clock_time_keeps_the_hour_estimate()
    {
        var utcNow = new DateTime(2026, 10, 21, 1, 0, 0, DateTimeKind.Utc);
        var eta = DeliveryPromise.ResolveUtc(utcNow, "Australia/Melbourne", null, 2);
        Assert.Equal(utcNow.AddHours(2), eta);
        Assert.Null(DeliveryPromise.Label(utcNow, "Australia/Melbourne", null));
    }
}
