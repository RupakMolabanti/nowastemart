using System.Text.RegularExpressions;

namespace Supermarket.Infrastructure.Delivery;

public static class DoorDashAddress
{
    public static string FormatAustralia(
        string? line1,
        string? line2,
        string? city,
        string? postalCode)
    {
        var parts = new[] { line1, line2, city, postalCode, "Australia" }
            .Where(s => !string.IsNullOrWhiteSpace(s))
            .Select(s => s!.Trim());
        return string.Join(", ", parts);
    }

    public static DoorDashAustraliaAddressComponents AustraliaComponents(
        string? line1,
        string? line2,
        string? city,
        string? postalCode)
    {
        return new DoorDashAustraliaAddressComponents(
            string.IsNullOrWhiteSpace(line1) ? null : line1.Trim(),
            string.IsNullOrWhiteSpace(line2) ? null : line2.Trim(),
            string.IsNullOrWhiteSpace(city) ? null : city.Trim(),
            TerritoryFromPostcode(postalCode),
            string.IsNullOrWhiteSpace(postalCode) ? null : postalCode.Trim(),
            "AU");
    }

    public static string? TerritoryFromPostcode(string? postalCode)
    {
        var digits = new string((postalCode ?? string.Empty).Where(char.IsDigit).ToArray());
        if (digits.Length != 4 || !int.TryParse(digits, out var code))
            return null;

        return code switch
        {
            >= 200 and <= 299 or >= 2600 and <= 2618 or >= 2900 and <= 2920 => "ACT",
            >= 800 and <= 999 => "NT",
            >= 1000 and <= 2599 or >= 2619 and <= 2899 or >= 2921 and <= 2999 => "NSW",
            >= 3000 and <= 3999 or >= 8000 and <= 8999 => "VIC",
            >= 4000 and <= 4999 or >= 9000 and <= 9999 => "QLD",
            >= 5000 and <= 5999 => "SA",
            >= 6000 and <= 6999 => "WA",
            >= 7000 and <= 7999 => "TAS",
            _ => null
        };
    }

    public static string ToE164Australia(string? phone)
    {
        if (string.IsNullOrWhiteSpace(phone))
            throw new InvalidOperationException("A phone number is required for DoorDash delivery.");

        var digits = Regex.Replace(phone.Trim(), @"[^\d+]", "");
        if (digits.StartsWith("+61", StringComparison.Ordinal) && digits.Length == 12)
            return digits;
        if (digits.StartsWith("61", StringComparison.Ordinal) && digits.Length == 11)
            return "+" + digits;
        if (digits.StartsWith("0", StringComparison.Ordinal) && digits.Length == 10)
            return "+61" + digits[1..];
        if (digits.StartsWith("+", StringComparison.Ordinal) && digits.Length is >= 9 and <= 16)
            return digits;

        throw new InvalidOperationException("Enter an Australian phone number for DoorDash delivery.");
    }

    public static string ExternalId(Guid id) => id.ToString("N");
}

public sealed record DoorDashAustraliaAddressComponents(
    string? street_address,
    string? sub_premise,
    string? locality,
    string? territory,
    string? postal_code,
    string country);
