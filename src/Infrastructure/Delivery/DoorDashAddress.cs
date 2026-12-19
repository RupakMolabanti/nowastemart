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
