using System.Text.RegularExpressions;

namespace Supermarket.Application.Inventory;

/// <summary>
/// Estimates owner waste avoided when near-expiry lots sell after expiry alerts.
/// </summary>
public static class ExpiryAlertSavingsCalculator
{
    public const int DefaultLookbackDays = 30;

    private static readonly Regex InventoryTagRegex = new(
        @"\[inventory:(?<id>[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})\]",
        RegexOptions.Compiled | RegexOptions.CultureInvariant | RegexOptions.IgnoreCase);

    public sealed record AlertStamp(Guid InventoryItemId, DateTime AlertedAtUtc);

    public sealed record SoldLine(
        Guid? InventoryItemId,
        DateTime PlacedAtUtc,
        DateOnly? ExpiryDate,
        int Quantity,
        decimal UnitPrice,
        decimal DiscountedUnitPrice,
        decimal? UnitCostPrice,
        decimal DiscountPercent);

    public sealed record Result(
        decimal WasteAvoidedAud,
        int UnitsSold,
        decimal CustomerDiscountAud,
        int LinesCounted);

    public static Dictionary<Guid, DateTime> ParseEarliestAlerts(IEnumerable<AlertStamp> alerts)
    {
        var map = new Dictionary<Guid, DateTime>();
        foreach (var alert in alerts)
        {
            if (!map.TryGetValue(alert.InventoryItemId, out var existing) || alert.AlertedAtUtc < existing)
                map[alert.InventoryItemId] = alert.AlertedAtUtc;
        }

        return map;
    }

    public static Guid? TryParseInventoryId(string? message)
    {
        if (string.IsNullOrWhiteSpace(message))
            return null;
        var m = InventoryTagRegex.Match(message);
        if (!m.Success || !Guid.TryParse(m.Groups["id"].Value, out var id))
            return null;
        return id;
    }

    public static Result Compute(
        IReadOnlyList<SoldLine> lines,
        IReadOnlyDictionary<Guid, DateTime> earliestAlertByInventoryId,
        int warningDays,
        DateTime lookbackStartUtc)
    {
        decimal wasteAvoided = 0m;
        decimal customerDiscount = 0m;
        var units = 0;
        var counted = 0;

        foreach (var line in lines)
        {
            if (line.Quantity <= 0 || line.PlacedAtUtc < lookbackStartUtc)
                continue;

            if (!Qualifies(line, earliestAlertByInventoryId, warningDays))
                continue;

            var unitValue = line.UnitCostPrice is > 0m
                ? line.UnitCostPrice.Value
                : line.UnitPrice;

            wasteAvoided += unitValue * line.Quantity;
            customerDiscount += Math.Max(0m, (line.UnitPrice - line.DiscountedUnitPrice) * line.Quantity);
            units += line.Quantity;
            counted++;
        }

        return new Result(
            Math.Round(wasteAvoided, 2, MidpointRounding.AwayFromZero),
            units,
            Math.Round(customerDiscount, 2, MidpointRounding.AwayFromZero),
            counted);
    }

    public static bool Qualifies(
        SoldLine line,
        IReadOnlyDictionary<Guid, DateTime> earliestAlertByInventoryId,
        int warningDays)
    {
        if (line.ExpiryDate is null)
            return false;

        var soldOn = DateOnly.FromDateTime(line.PlacedAtUtc);
        var daysToExpiry = line.ExpiryDate.Value.DayNumber - soldOn.DayNumber;

        // Sold while inside the expiry-alert window (or up to 1 day after printed expiry).
        var inAlertWindow = daysToExpiry <= warningDays && daysToExpiry >= -1;

        var afterAlert = line.InventoryItemId is Guid lotId
                         && earliestAlertByInventoryId.TryGetValue(lotId, out var alertedAt)
                         && line.PlacedAtUtc >= alertedAt;

        // Prefer causal alert→sale; also count near-expiry discounted / window sales
        // when alert history is missing (e.g. before tagging existed).
        if (afterAlert)
            return true;

        if (!inAlertWindow)
            return false;

        return line.DiscountPercent > 0m || daysToExpiry <= 7;
    }
}