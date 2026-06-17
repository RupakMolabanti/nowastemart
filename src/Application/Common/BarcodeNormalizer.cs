namespace Supermarket.Application.Common;

public static class BarcodeNormalizer
{
    /// <summary>Digits-only form used for EAN/UPC matching.</summary>
    public static string DigitsOnly(string? value)
    {
        if (string.IsNullOrWhiteSpace(value))
            return string.Empty;

        return new string(value.Where(char.IsDigit).ToArray());
    }

    /// <summary>Candidate codes to match (exact, EAN-13 padded, UPC-A from EAN).</summary>
    public static IReadOnlyList<string> MatchKeys(string? scanned)
    {
        var digits = DigitsOnly(scanned);
        if (digits.Length == 0)
            return Array.Empty<string>();

        var keys = new HashSet<string>(StringComparer.Ordinal);

        void Add(string? code)
        {
            if (string.IsNullOrWhiteSpace(code))
                return;

            var trimmed = code.Trim();
            if (trimmed.Length > 0)
                keys.Add(trimmed);

            var onlyDigits = DigitsOnly(trimmed);
            if (onlyDigits.Length > 0)
                keys.Add(onlyDigits);
        }

        Add(scanned);
        Add(digits);

        if (digits.Length == 12)
            Add("0" + digits);

        if (digits.Length == 13 && digits.StartsWith('0'))
            Add(digits[1..]);

        if (digits.Length < 13)
            Add(digits.PadLeft(13, '0'));

        return keys.ToList();
    }
}
