using System.Globalization;

namespace Supermarket.Application.Orders;

/// <summary>
/// Turns a store's "deliver by" clock time into the customer's promised arrival.
/// Orders placed before that time are delivered today by it. Later orders are delivered the next day by the same time.
/// </summary>
public static class DeliveryPromise
{
    public static bool TryParseClock(string? raw, out TimeSpan? time)
    {
        time = null;
        if (string.IsNullOrWhiteSpace(raw))
            return true;

        if (!TimeSpan.TryParseExact(
                raw.Trim(),
                ["h\\:mm", "hh\\:mm", "h\\:mm\\:ss", "hh\\:mm\\:ss"],
                CultureInfo.InvariantCulture,
                out var parsed)
            || parsed < TimeSpan.Zero
            || parsed >= TimeSpan.FromDays(1))
        {
            return false;
        }

        time = parsed;
        return true;
    }

    public static string? FormatClock(TimeSpan? time)
        => time is null ? null : $"{(int)time.Value.TotalHours:00}:{time.Value.Minutes:00}";

    public static DateTime ResolveUtc(DateTime utcNow, string? timeZoneId, TimeSpan? byLocalTime, int fallbackHours)
    {
        if (byLocalTime is not { } by)
            return utcNow.AddHours(Math.Max(1, fallbackHours));

        var zone = FindZone(timeZoneId);
        var localNow = TimeZoneInfo.ConvertTimeFromUtc(DateTime.SpecifyKind(utcNow, DateTimeKind.Utc), zone);
        var day = localNow.TimeOfDay < by ? localNow.Date : localNow.Date.AddDays(1);
        var localDeadline = DateTime.SpecifyKind(day + by, DateTimeKind.Unspecified);
        return TimeZoneInfo.ConvertTimeToUtc(localDeadline, zone);
    }

    public static string? Label(DateTime utcNow, string? timeZoneId, TimeSpan? byLocalTime)
    {
        if (byLocalTime is null)
            return null;

        var zone = FindZone(timeZoneId);
        var etaUtc = ResolveUtc(utcNow, timeZoneId, byLocalTime, 1);
        var localNow = TimeZoneInfo.ConvertTimeFromUtc(DateTime.SpecifyKind(utcNow, DateTimeKind.Utc), zone);
        var localEta = TimeZoneInfo.ConvertTimeFromUtc(DateTime.SpecifyKind(etaUtc, DateTimeKind.Utc), zone);
        var clock = localEta.ToString("h:mm tt", CultureInfo.InvariantCulture);
        var when = localEta.Date == localNow.Date ? "Today" : "Tomorrow";
        return $"{when} by {clock}";
    }

    private static TimeZoneInfo FindZone(string? timeZoneId)
    {
        var id = string.IsNullOrWhiteSpace(timeZoneId) ? "Australia/Melbourne" : timeZoneId.Trim();
        try
        {
            return TimeZoneInfo.FindSystemTimeZoneById(id);
        }
        catch (TimeZoneNotFoundException)
        {
            return TimeZoneInfo.Utc;
        }
    }
}
