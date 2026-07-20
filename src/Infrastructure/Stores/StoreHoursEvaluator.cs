using System.Globalization;
using System.Text.Json;

namespace Supermarket.Infrastructure.Stores;

public static class StoreHoursEvaluator
{
    private static readonly string[] DayKeys =
    [
        "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"
    ];

    private static readonly string[] DayLabels =
    [
        "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"
    ];

    /// <summary>Default AU supermarket hours when the store has none configured.</summary>
    public const string DefaultOpeningHoursJson =
        """{"monday":"08:00-20:00","tuesday":"08:00-20:00","wednesday":"08:00-20:00","thursday":"08:00-20:00","friday":"08:00-20:00","saturday":"08:00-20:00","sunday":"09:00-18:00"}""";

    public const string DefaultTimeZoneId = "Australia/Melbourne";

    public static IReadOnlyList<(string Day, string HoursLabel, bool IsClosed)> GetWeeklyHours(string? openingHoursJson)
    {
        var map = ParseHoursMap(openingHoursJson);
        var list = new List<(string, string, bool)>(7);
        for (var i = 0; i < 7; i++)
        {
            var key = DayKeys[i];
            if (!map.TryGetValue(key, out var raw) || string.IsNullOrWhiteSpace(raw) || IsClosedToken(raw))
            {
                list.Add((DayLabels[i], "Closed", true));
                continue;
            }

            list.Add((DayLabels[i], FormatHoursLabel(raw), false));
        }

        return list;
    }

    public static (bool? IsOpenNow, string OpenStatus, string? TodayHours) Evaluate(
        string? openingHoursJson,
        string? timeZoneId,
        DateTimeOffset? utcNow = null)
    {
        var nowUtc = utcNow ?? DateTimeOffset.UtcNow;
        var local = ToLocal(nowUtc, timeZoneId);
        var dayIndex = ((int)local.DayOfWeek + 6) % 7; // Monday=0
        var map = ParseHoursMap(openingHoursJson);
        var key = DayKeys[dayIndex];

        if (!map.TryGetValue(key, out var raw) || string.IsNullOrWhiteSpace(raw) || IsClosedToken(raw))
            return (false, "Closed", "Closed today");

        if (!TryParseRange(raw, out var open, out var close))
            return (null, "Hours unavailable", raw.Trim());

        var todayLabel = FormatHoursLabel(raw);
        var time = local.TimeOfDay;
        var openNow = time >= open && time < close;
        return (openNow, openNow ? "Open" : "Closed", todayLabel);
    }

    private static DateTimeOffset ToLocal(DateTimeOffset utcNow, string? timeZoneId)
    {
        try
        {
            var tz = TimeZoneInfo.FindSystemTimeZoneById(
                string.IsNullOrWhiteSpace(timeZoneId) ? DefaultTimeZoneId : timeZoneId.Trim());
            return TimeZoneInfo.ConvertTime(utcNow, tz);
        }
        catch (TimeZoneNotFoundException)
        {
            try
            {
                // Windows may use different IDs.
                var tz = TimeZoneInfo.FindSystemTimeZoneById("AUS Eastern Standard Time");
                return TimeZoneInfo.ConvertTime(utcNow, tz);
            }
            catch
            {
                return utcNow.ToOffset(TimeSpan.FromHours(10));
            }
        }
        catch (InvalidTimeZoneException)
        {
            return utcNow.ToOffset(TimeSpan.FromHours(10));
        }
    }

    private static Dictionary<string, string> ParseHoursMap(string? openingHoursJson)
    {
        var json = string.IsNullOrWhiteSpace(openingHoursJson) ? DefaultOpeningHoursJson : openingHoursJson.Trim();
        try
        {
            using var doc = JsonDocument.Parse(json);
            var dict = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            foreach (var prop in doc.RootElement.EnumerateObject())
            {
                if (prop.Value.ValueKind == JsonValueKind.String)
                    dict[prop.Name.ToLowerInvariant()] = prop.Value.GetString() ?? "";
                else if (prop.Value.ValueKind == JsonValueKind.Object)
                {
                    if (prop.Value.TryGetProperty("closed", out var closed) && closed.ValueKind == JsonValueKind.True)
                        dict[prop.Name.ToLowerInvariant()] = "closed";
                    else if (prop.Value.TryGetProperty("open", out var openEl)
                             && prop.Value.TryGetProperty("close", out var closeEl))
                        dict[prop.Name.ToLowerInvariant()] = $"{openEl.GetString()}-{closeEl.GetString()}";
                }
            }

            return dict.Count > 0 ? dict : ParseHoursMap(DefaultOpeningHoursJson);
        }
        catch
        {
            return ParseHoursMap(DefaultOpeningHoursJson);
        }
    }

    private static bool IsClosedToken(string raw)
        => raw.Trim().Equals("closed", StringComparison.OrdinalIgnoreCase);

    private static bool TryParseRange(string raw, out TimeSpan open, out TimeSpan close)
    {
        open = default;
        close = default;
        var parts = raw.Split('-', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries);
        if (parts.Length != 2)
            return false;

        return TimeSpan.TryParseExact(parts[0], "hh\\:mm", CultureInfo.InvariantCulture, out open)
               && TimeSpan.TryParseExact(parts[1], "hh\\:mm", CultureInfo.InvariantCulture, out close)
               && close > open;
    }

    private static string FormatHoursLabel(string raw)
    {
        if (!TryParseRange(raw, out var open, out var close))
            return raw.Trim();
        return $"{FormatTime(open)} – {FormatTime(close)}";
    }

    private static string FormatTime(TimeSpan time)
    {
        var dt = DateTime.Today.Add(time);
        return dt.ToString("h:mm tt", CultureInfo.GetCultureInfo("en-AU"));
    }
}
