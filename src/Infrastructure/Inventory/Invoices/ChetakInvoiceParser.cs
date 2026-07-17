using System.Globalization;
using System.Text.RegularExpressions;
using Supermarket.Application.Inventory.Interfaces;

namespace Supermarket.Infrastructure.Inventory.Invoices;

/// <summary>
/// Parses Chetak Melbourne packing-slip / invoice PDFs.
/// Columns: ordered cartons | received cartons | unit | code | name(unitsPerCtn) | carton price | line total.
/// Skips unreceived (received = 0). Free lines keep qty with $0 cost/total.
/// </summary>
public sealed class ChetakInvoiceParser : IInvoiceLineParser
{
    private static readonly Regex LineRegex = new(
        @"^(?<ordered>\d+)\s+(?<received>\d+)\s+(?:\*\s+)?(?<unit>CAS|PK|TRY)\s+(?<code>[A-Za-z0-9]+)\s+(?<name>.+?)\s+(?<carton>\d+\.\d{2})\s+(?<total>\d+(?:\.\d{2})?)(?:\s*\+\s*(?<tax>\d+\.\d{2}))?\s*$",
        RegexOptions.Compiled | RegexOptions.CultureInvariant);

    private static readonly Regex UnitsInNameRegex = new(
        @"^(?<base>.+?)\((?<units>\d+)\)\s*$",
        RegexOptions.Compiled | RegexOptions.CultureInvariant);

    private static readonly Regex InvoiceNumberRegex = new(
        @"Invoice\s*#\s*(?<num>\d+)",
        RegexOptions.Compiled | RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    private static readonly Regex HeaderInvoiceRegex = new(
        @"^(?<date>\d{1,2}/\d{1,2}/\d{4})\s+(?<inv>\d+)\s+\d+\s+of\s+\d+",
        RegexOptions.Compiled | RegexOptions.CultureInvariant);

    public string Name => "Chetak";

    public bool CanParse(string fullText, string? supplierName)
    {
        if (!string.IsNullOrWhiteSpace(supplierName) &&
            supplierName.Contains("chetak", StringComparison.OrdinalIgnoreCase))
            return true;

        return fullText.Contains("CHETAK", StringComparison.OrdinalIgnoreCase);
    }

    public InvoiceParseRawResult Parse(string fullText)
    {
        var warnings = new List<string>();
        var lines = new List<InvoiceParseRawLine>();
        var skippedUnreceived = 0;

        string? invoiceNumber = null;
        string? invoiceDate = null;

        var invMatch = InvoiceNumberRegex.Match(fullText);
        if (invMatch.Success)
            invoiceNumber = invMatch.Groups["num"].Value;

        // PdfPig may glue words without newlines; also try splitting on common boundaries.
        var rawLines = NormalizeToLines(fullText);

        foreach (var raw in rawLines)
        {
            var line = raw.Trim();
            if (line.Length == 0)
                continue;

            if (line.Contains("*** Free!", StringComparison.OrdinalIgnoreCase) ||
                line.Contains("CONTINUED ON NEXT PAGE", StringComparison.OrdinalIgnoreCase) ||
                line.StartsWith("Frozen-", StringComparison.OrdinalIgnoreCase) ||
                line.StartsWith("Grocery-", StringComparison.OrdinalIgnoreCase) ||
                line.StartsWith("SOLD ", StringComparison.OrdinalIgnoreCase) ||
                line.StartsWith("TO ", StringComparison.OrdinalIgnoreCase) ||
                line.StartsWith("Accounts Payable", StringComparison.OrdinalIgnoreCase) ||
                line.StartsWith("Thank you", StringComparison.OrdinalIgnoreCase) ||
                line.StartsWith("NO Refunds", StringComparison.OrdinalIgnoreCase) ||
                line.StartsWith("Please remember", StringComparison.OrdinalIgnoreCase) ||
                line.StartsWith("GROSS WT", StringComparison.OrdinalIgnoreCase) ||
                line.StartsWith("TotDue", StringComparison.OrdinalIgnoreCase) ||
                line.StartsWith("Tot Boxes", StringComparison.OrdinalIgnoreCase) ||
                line.StartsWith("Freight:", StringComparison.OrdinalIgnoreCase) ||
                line.StartsWith("Pk#", StringComparison.OrdinalIgnoreCase) ||
                line.StartsWith("-- ", StringComparison.OrdinalIgnoreCase))
                continue;

            var header = HeaderInvoiceRegex.Match(line);
            if (header.Success)
            {
                invoiceDate ??= header.Groups["date"].Value;
                invoiceNumber ??= header.Groups["inv"].Value;
                continue;
            }

            var match = LineRegex.Match(line);
            if (!match.Success)
                continue;

            var ordered = int.Parse(match.Groups["ordered"].Value, CultureInfo.InvariantCulture);
            var received = int.Parse(match.Groups["received"].Value, CultureInfo.InvariantCulture);
            var unit = match.Groups["unit"].Value;
            var code = match.Groups["code"].Value;
            var rawName = match.Groups["name"].Value.Trim();
            var cartonPrice = decimal.Parse(match.Groups["carton"].Value, CultureInfo.InvariantCulture);
            var lineTotal = decimal.Parse(match.Groups["total"].Value, CultureInfo.InvariantCulture);

            if (received <= 0)
            {
                skippedUnreceived++;
                continue;
            }

            var (cleanedName, unitsPerCarton) = SplitNameAndUnits(rawName);
            if (unitsPerCarton <= 0)
            {
                warnings.Add($"Could not read units-per-carton for “{rawName}”; defaulting to 1.");
                unitsPerCarton = 1;
            }

            var isFree = lineTotal == 0m;
            var receivedUnits = checked(received * unitsPerCarton);
            var unitCost = isFree
                ? 0m
                : Math.Round(cartonPrice / unitsPerCarton, 4, MidpointRounding.AwayFromZero);

            lines.Add(new InvoiceParseRawLine(
                RawName: rawName,
                CleanedName: cleanedName,
                SupplierCode: code,
                UnitType: unit,
                UnitsPerCarton: unitsPerCarton,
                CartonsOrdered: ordered,
                CartonsReceived: received,
                ReceivedUnits: receivedUnits,
                CartonPrice: cartonPrice,
                UnitCost: unitCost,
                LineTotal: isFree ? 0m : lineTotal,
                IsFree: isFree));
        }

        if (skippedUnreceived > 0)
            warnings.Add($"Skipped {skippedUnreceived} ordered-but-not-received line(s).");

        if (lines.Count == 0)
            warnings.Add("No receivable product lines were found on this Chetak invoice.");

        return new InvoiceParseRawResult(
            SupplierHint: "Chetak Melbourne",
            InvoiceNumber: invoiceNumber,
            InvoiceDate: invoiceDate,
            Lines: lines,
            Warnings: warnings);
    }

    internal static (string CleanedName, int UnitsPerCarton) SplitNameAndUnits(string rawName)
    {
        var m = UnitsInNameRegex.Match(rawName.Trim());
        if (!m.Success)
            return (rawName.Trim(), 0);

        var units = int.Parse(m.Groups["units"].Value, CultureInfo.InvariantCulture);
        var cleaned = m.Groups["base"].Value.Trim();
        return (cleaned, units);
    }

    /// <summary>
    /// PdfPig often returns one long string per page. Reconstruct logical lines by splitting
    /// before each product row (digit digit unit-code pattern) and known markers.
    /// </summary>
    internal static IReadOnlyList<string> NormalizeToLines(string fullText)
    {
        if (string.IsNullOrWhiteSpace(fullText))
            return Array.Empty<string>();

        // Prefer real newlines when the extractor already rebuilt visual rows.
        if (fullText.Contains('\n') &&
            fullText.Split('\n').Count(l => LineRegex.IsMatch(l.Trim())) >= 3)
        {
            return fullText
                .Replace("\r\n", "\n")
                .Replace('\r', '\n')
                .Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        }

        // Collapse existing newlines to spaces, then re-split on product-row boundaries.
        // PdfPig page.Text usually has no per-row newlines; only page breaks via AppendLine.
        var flat = fullText
            .Replace("\r\n", "\n")
            .Replace('\r', '\n')
            .Replace('\n', ' ');

        flat = Regex.Replace(flat, @"\s{2,}", " ");

        // PdfPig often glues "0.00" + next ordered qty "1" into "0.001" with no space.
        flat = Regex.Replace(
            flat,
            @"(?<=\.\d{2})(?=\d+\s+\d+\s+(?:\*\s+)?(?:CAS|PK|TRY)\s)",
            " ");

        // Insert breaks before product rows: "1 0 * CAS" or "1 1 CAS"
        var spaced = Regex.Replace(
            flat,
            @"(?<=\S)\s+(?=(\d+\s+\d+\s+(?:\*\s+)?(?:CAS|PK|TRY)\s))",
            "\n");

        spaced = Regex.Replace(spaced, @"(?<=\S)\s+(?=\*\s*\*\*\*\s*Free!)", "\n");
        spaced = Regex.Replace(spaced, @"(?<=\S)\s+(?=CONTINUED ON NEXT PAGE)", "\n");
        spaced = Regex.Replace(spaced, @"(?<=\S)\s+(?=Frozen-{2,})", "\n");
        spaced = Regex.Replace(spaced, @"(?<=\S)\s+(?=Grocery-{2,})", "\n");
        spaced = Regex.Replace(spaced, @"(?<=\S)\s+(?=Thank you for ordering)", "\n");
        spaced = Regex.Replace(spaced, @"(?<=\S)\s+(?=Please remember)", "\n");
        spaced = Regex.Replace(spaced, @"(?<=\S)\s+(?=NO Refunds)", "\n");
        spaced = Regex.Replace(spaced, @"(?<=\S)\s+(?=GROSS WT)", "\n");
        spaced = Regex.Replace(spaced, @"(?<=\S)\s+(?=TotDue)", "\n");
        spaced = Regex.Replace(spaced, @"(?<=\S)\s+(?=Tot Boxes)", "\n");
        spaced = Regex.Replace(spaced, @"(?<=\S)\s+(?=Freight:)", "\n");
        spaced = Regex.Replace(spaced, @"(?<=\S)\s+(?=Pk#)", "\n");
        spaced = Regex.Replace(spaced, @"(?<=\S)\s+(?=-- \d+ of \d+ --)", "\n");
        // Header date + invoice when glued as "3233991 of 5"
        spaced = Regex.Replace(
            spaced,
            @"(?<date>\d{1,2}/\d{1,2}/\d{4})\s*(?<inv>\d+)(?=\d+\s+of\s+\d+)",
            "${date} ${inv} ");

        return spaced.Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
    }
}
