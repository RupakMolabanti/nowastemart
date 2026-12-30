using System.Globalization;
using System.Text.RegularExpressions;

namespace Supermarket.Application.Inventory;

/// <summary>
/// Compares pack sizes and distinctive words so similar invoice lines are not treated as the same product.
/// Volume and mass are compared on the same numeric scale, so 1 L and 1 kg can still match,
/// while 500 ml and 1 kg do not.
/// </summary>
public static class InvoiceNameCompatibility
{
    private static readonly Regex SizeRegex = new(
        @"(?<num>\d+(?:[.,]\d+)?)\s*(?<unit>kg|g|gm|ml|l|lt|ltr|litre|liter)\b|(?<half>\d+)\s*/\s*(?<den>\d+)\s*(?<hunit>l|lt|ltr|litre|liter)\b",
        RegexOptions.Compiled | RegexOptions.CultureInvariant | RegexOptions.IgnoreCase);

    private static readonly HashSet<string> GenericWords = new(StringComparer.Ordinal)
    {
        "pure", "poly", "pack", "pcs", "piece", "pieces", "carton", "box", "case", "with", "from"
    };

    public static bool SizesConflict(string? left, string? right)
    {
        if (!TryGetPackSize(left, out var leftSize) || !TryGetPackSize(right, out var rightSize))
            return false;

        var larger = Math.Max(leftSize, rightSize);
        if (larger <= 0)
            return false;

        return Math.Abs(leftSize - rightSize) / larger > 0.15;
    }

    public static bool DistinctiveWordsConflict(string? left, string? right)
    {
        var leftWords = DistinctiveWords(left);
        var rightWords = DistinctiveWords(right);
        if (leftWords.Count == 0 || rightWords.Count == 0)
            return false;

        var leftOnly = leftWords.Any(word => !rightWords.Any(other => WordsClose(word, other)));
        var rightOnly = rightWords.Any(word => !leftWords.Any(other => WordsClose(word, other)));
        return leftOnly && rightOnly;
    }

    public static bool CanMatch(string? left, string? right)
        => !SizesConflict(left, right) && !DistinctiveWordsConflict(left, right);

    public static bool TryGetPackSize(string? name, out double size)
    {
        size = 0;
        if (string.IsNullOrWhiteSpace(name))
            return false;

        var match = SizeRegex.Match(name);
        if (!match.Success)
            return false;

        if (match.Groups["half"].Success
            && int.TryParse(match.Groups["half"].Value, NumberStyles.Integer, CultureInfo.InvariantCulture, out var num)
            && int.TryParse(match.Groups["den"].Value, NumberStyles.Integer, CultureInfo.InvariantCulture, out var den)
            && den > 0)
        {
            size = num / (double)den * 1000d;
            return size > 0;
        }

        var raw = match.Groups["num"].Value.Replace(',', '.');
        if (!double.TryParse(raw, NumberStyles.Number, CultureInfo.InvariantCulture, out var value) || value <= 0)
            return false;

        var unit = match.Groups["unit"].Value.ToLowerInvariant();
        size = unit switch
        {
            "kg" => value * 1000d,
            "g" or "gm" => value,
            "ml" => value,
            _ => value * 1000d
        };
        return size > 0;
    }

    private static List<string> DistinctiveWords(string? name)
    {
        if (string.IsNullOrWhiteSpace(name))
            return [];

        return Regex.Split(name.ToLowerInvariant(), @"[^a-z0-9]+")
            .Where(word => word.Length >= 6 && !GenericWords.Contains(word) && !word.All(char.IsDigit))
            .Distinct()
            .ToList();
    }

    private static bool WordsClose(string left, string right)
    {
        if (left == right || left.Contains(right, StringComparison.Ordinal) || right.Contains(left, StringComparison.Ordinal))
            return true;
        if (left.Length < 5 || right.Length < 5)
            return false;
        return EditDistance(left, right) <= 1;
    }

    private static int EditDistance(string left, string right)
    {
        var prev = new int[right.Length + 1];
        var curr = new int[right.Length + 1];
        for (var j = 0; j <= right.Length; j++)
            prev[j] = j;

        for (var i = 1; i <= left.Length; i++)
        {
            curr[0] = i;
            for (var j = 1; j <= right.Length; j++)
            {
                var cost = left[i - 1] == right[j - 1] ? 0 : 1;
                curr[j] = Math.Min(Math.Min(curr[j - 1] + 1, prev[j] + 1), prev[j - 1] + cost);
            }

            (prev, curr) = (curr, prev);
        }

        return prev[right.Length];
    }
}
