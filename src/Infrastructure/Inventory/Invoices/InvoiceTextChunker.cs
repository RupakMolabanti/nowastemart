using System.Text;
using System.Text.RegularExpressions;

namespace Supermarket.Infrastructure.Inventory.Invoices;

/// <summary>
/// Splits a long invoice into small sections so a multi-page read does not stop after the first lines.
/// </summary>
public static class InvoiceTextChunker
{
    public const int MaxProductRowsPerChunk = 10;

    private static readonly Regex PageMarker = new(
        @"^\[\[page\s+\d+\]\]\s*$",
        RegexOptions.Compiled | RegexOptions.CultureInvariant | RegexOptions.IgnoreCase | RegexOptions.Multiline);

    private static readonly Regex ChetakProductRow = new(
        @"^\s*\d+\s+\d+\s+\*?\s*(CAS|PK|TRY)\b",
        RegexOptions.Compiled | RegexOptions.CultureInvariant | RegexOptions.IgnoreCase);

    private static readonly Regex Money = new(
        @"\d+\.\d{2}",
        RegexOptions.Compiled | RegexOptions.CultureInvariant);

    private static readonly Regex SummaryRow = new(
        @"\b(total|subtotal|gst|tax|freight|balance|continued|page\s+\d|sale amount|thank you|amount due)\b",
        RegexOptions.Compiled | RegexOptions.CultureInvariant | RegexOptions.IgnoreCase);

    public static IReadOnlyList<string> Split(string documentText)
    {
        var text = (documentText ?? string.Empty).Trim();
        if (text.Length == 0)
            return [];

        var pages = SplitPages(text);
        var header = HeaderLines(pages[0]);
        var chunks = new List<string>();

        foreach (var page in pages)
        {
            var rows = page.Replace("\r\n", "\n").Split('\n');
            var current = new StringBuilder();
            var productRows = 0;
            var chunkHasBody = false;

            void Flush()
            {
                if (!chunkHasBody)
                    return;
                var body = current.ToString().Trim();
                if (body.Length == 0)
                    return;
                chunks.Add(header.Length == 0 || body.StartsWith(header, StringComparison.Ordinal)
                    ? body
                    : header + "\n" + body);
                current.Clear();
                productRows = 0;
                chunkHasBody = false;
            }

            foreach (var row in rows)
            {
                if (PageMarker.IsMatch(row.Trim()))
                    continue;

                var isProduct = IsProductRow(row);
                if (isProduct && productRows >= MaxProductRowsPerChunk)
                    Flush();

                current.AppendLine(row);
                chunkHasBody = true;
                if (isProduct)
                    productRows++;
            }

            Flush();
        }

        return chunks.Count == 0 ? [text] : chunks;
    }

    public static int CountProductRows(string text)
    {
        if (string.IsNullOrWhiteSpace(text))
            return 0;

        return text.Replace("\r\n", "\n")
            .Split('\n')
            .Count(IsProductRow);
    }

    public static bool IsProductRow(string row)
    {
        var line = (row ?? string.Empty).Trim();
        if (line.Length < 8 || SummaryRow.IsMatch(line) || PageMarker.IsMatch(line))
            return false;
        if (ChetakProductRow.IsMatch(line))
            return true;
        return Money.Matches(line).Count >= 2 && line.Any(char.IsLetter);
    }

    private static List<string> SplitPages(string text)
    {
        var normalized = text.Replace("\r\n", "\n");
        if (!PageMarker.IsMatch(normalized))
            return [normalized];

        return PageMarker.Split(normalized)
            .Select(page => page.Trim())
            .Where(page => page.Length > 0)
            .ToList();
    }

    private static string HeaderLines(string firstPage)
    {
        var header = new List<string>();
        foreach (var row in firstPage.Replace("\r\n", "\n").Split('\n'))
        {
            if (IsProductRow(row))
                break;
            if (!string.IsNullOrWhiteSpace(row) && !PageMarker.IsMatch(row.Trim()))
                header.Add(row.TrimEnd());
            if (header.Count >= 16)
                break;
        }

        return string.Join('\n', header);
    }
}
