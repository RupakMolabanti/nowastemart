using System.Text;

namespace Supermarket.Infrastructure.Inventory;

internal static class OwnerAnalyticsDigest
{
    public const string NoSupplierLabel = "No supplier recorded";

    public sealed record Line(
        Guid ProductId,
        string ProductName,
        string SupplierName,
        string Kind,
        string Detail);

    public static string PeriodLabel(DateTime australiaLocalNow) =>
        australiaLocalNow.Hour < 12 ? "Morning" : "Evening";

    public static string BuildSubject(string period, int lineCount) =>
        lineCount == 1
            ? $"Store analytics: {period} digest — 1 item needs attention"
            : $"Store analytics: {period} digest — {lineCount} items need attention";

    public static string BuildBody(string period, IReadOnlyList<Line> lines)
    {
        var sb = new StringBuilder();
        sb.AppendLine($"NoWasteMart {period.ToLowerInvariant()} analytics digest");
        sb.AppendLine();
        sb.AppendLine("Items are grouped by supplier so you can plan restocks quickly.");
        sb.AppendLine("Low-stock lines include same-brand restock price and a cheaper brand/vendor option when buy history exists.");
        sb.AppendLine();

        foreach (var supplierGroup in lines
                     .GroupBy(l => string.IsNullOrWhiteSpace(l.SupplierName) ? NoSupplierLabel : l.SupplierName.Trim(),
                         StringComparer.OrdinalIgnoreCase)
                     .OrderBy(g => g.Key.Equals(NoSupplierLabel, StringComparison.OrdinalIgnoreCase) ? 1 : 0)
                     .ThenBy(g => g.Key, StringComparer.OrdinalIgnoreCase))
        {
            sb.AppendLine($"══ {supplierGroup.Key} ══");
            sb.AppendLine();

            foreach (var kindGroup in supplierGroup
                         .GroupBy(l => l.Kind)
                         .OrderBy(g => KindSortOrder(g.Key)))
            {
                sb.AppendLine($"  {kindGroup.Key}");
                foreach (var line in kindGroup.OrderBy(l => l.ProductName, StringComparer.OrdinalIgnoreCase))
                    sb.AppendLine($"    · {line.ProductName} — {line.Detail}");
                sb.AppendLine();
            }
        }

        sb.AppendLine("Open the owner dashboard → Analytics / Inventory to act on these items.");
        return sb.ToString().TrimEnd();
    }

    private static int KindSortOrder(string kind) => kind switch
    {
        "Expiry" => 0,
        "Low stock" => 1,
        "Shelf vacancy" => 2,
        "Slow moving" => 3,
        _ => 9
    };
}

public static class AustraliaEasternTime
{
    public static TimeZoneInfo Zone
    {
        get
        {
            try
            {
                return TimeZoneInfo.FindSystemTimeZoneById("Australia/Sydney");
            }
            catch (TimeZoneNotFoundException)
            {
            }
            catch (InvalidTimeZoneException)
            {
            }

            try
            {
                return TimeZoneInfo.FindSystemTimeZoneById("AUS Eastern Standard Time");
            }
            catch (TimeZoneNotFoundException)
            {
            }
            catch (InvalidTimeZoneException)
            {
            }

            return TimeZoneInfo.Utc;
        }
    }

    public static DateTime NowLocal() =>
        TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, Zone);
}
