using System.Globalization;
using System.Text.RegularExpressions;
using Supermarket.Application.Inventory.Interfaces;

namespace Supermarket.Infrastructure.Inventory.Invoices;

/// <summary>
/// Parses Freshco Foods Victoria tax invoices.
/// Row shape: Description Qty Unit Rate FRE gst Amount
/// Qty is total units; Rate is unit cost. Pack size often in description as (12PKT).
/// </summary>
public sealed class FreshcoInvoiceParser : IInvoiceLineParser
{
    private static readonly Regex LineRegex = new(
        @"^(?<name>.+?)\s+(?<qty>\d+)\s+(?<unit>[A-Za-z]+)\s+(?<rate>\d+\.\d{2})\s+FRE\s+(?<gst>\d+\.\d{2})\s+(?<amount>\d+\.\d{2})\s*$",
        RegexOptions.Compiled | RegexOptions.CultureInvariant | RegexOptions.IgnoreCase);

    private static readonly Regex PackInNameRegex = new(
        @"\((?<n>\d+)\s*(?<u>PKT|JAR|BKT|BTL|SACHETS?)\)",
        RegexOptions.Compiled | RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    private static readonly Regex InvoiceNumberRegex = new(
        @"(?:Tax\s*Invoice\s*#|V)(?<num>\d{4,})",
        RegexOptions.Compiled | RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    private static readonly Regex InvoiceDateRegex = new(
        @"(?<date>\d{1,2}/\d{1,2}/\d{4})",
        RegexOptions.Compiled | RegexOptions.CultureInvariant);

    public string Name => "Freshco";

    public bool CanParse(string fullText, string? supplierName)
    {
        if (!string.IsNullOrWhiteSpace(supplierName) &&
            supplierName.Contains("freshco", StringComparison.OrdinalIgnoreCase))
            return true;

        return fullText.Contains("FRESHCO", StringComparison.OrdinalIgnoreCase)
               || fullText.Contains("freshcofoods.com.au", StringComparison.OrdinalIgnoreCase);
    }

    public InvoiceParseRawResult Parse(string fullText)
    {
        var warnings = new List<string>();
        var lines = new List<InvoiceParseRawLine>();

        string? invoiceNumber = null;
        var invMatch = Regex.Match(fullText, @"Tax Invoice #\s*(?<num>V?\d+)|(?<num>V\d{4,})", RegexOptions.IgnoreCase);
        if (invMatch.Success)
            invoiceNumber = invMatch.Groups["num"].Value;
        if (string.IsNullOrWhiteSpace(invoiceNumber))
        {
            var alt = InvoiceNumberRegex.Match(fullText);
            if (alt.Success)
                invoiceNumber = "V" + alt.Groups["num"].Value.TrimStart('V', 'v');
        }

        // Prefer the invoice date near the header (first date on page).
        string? invoiceDate = null;
        var dateMatch = InvoiceDateRegex.Match(fullText);
        if (dateMatch.Success)
            invoiceDate = dateMatch.Groups["date"].Value;

        foreach (var raw in SplitLines(fullText))
        {
            var line = raw.Trim();
            if (line.Length == 0)
                continue;

            if (line.StartsWith("Description", StringComparison.OrdinalIgnoreCase) ||
                line.StartsWith("**********", StringComparison.OrdinalIgnoreCase) ||
                line.StartsWith("Page ", StringComparison.OrdinalIgnoreCase) ||
                line.StartsWith("Tax Invoice", StringComparison.OrdinalIgnoreCase) ||
                line.StartsWith("Terms and Conditions", StringComparison.OrdinalIgnoreCase) ||
                line.StartsWith("EFT PAYMENT", StringComparison.OrdinalIgnoreCase) ||
                line.StartsWith("RECEIVER", StringComparison.OrdinalIgnoreCase) ||
                line.StartsWith("Subtotal", StringComparison.OrdinalIgnoreCase) ||
                line.StartsWith("Total", StringComparison.OrdinalIgnoreCase) ||
                line.StartsWith("$", StringComparison.Ordinal))
                continue;

            var match = LineRegex.Match(line);
            if (!match.Success)
                continue;

            var rawName = match.Groups["name"].Value.Trim();
            var qty = int.Parse(match.Groups["qty"].Value, CultureInfo.InvariantCulture);
            var unit = match.Groups["unit"].Value.ToUpperInvariant();
            var rate = decimal.Parse(match.Groups["rate"].Value, CultureInfo.InvariantCulture);
            var amount = decimal.Parse(match.Groups["amount"].Value, CultureInfo.InvariantCulture);

            if (qty <= 0)
                continue;

            var unitsPerCarton = qty;
            var pack = PackInNameRegex.Match(rawName);
            if (pack.Success && int.TryParse(pack.Groups["n"].Value, out var n) && n > 0)
                unitsPerCarton = n;

            var cartons = unitsPerCarton > 0 ? Math.Max(1, (int)Math.Round((decimal)qty / unitsPerCarton)) : 1;
            var isFree = amount == 0m;

            lines.Add(new InvoiceParseRawLine(
                RawName: rawName,
                CleanedName: CleanProductName(rawName),
                SupplierCode: null,
                UnitType: unit,
                UnitsPerCarton: unitsPerCarton,
                CartonsOrdered: cartons,
                CartonsReceived: cartons,
                ReceivedUnits: qty,
                CartonPrice: cartons > 0 ? Math.Round(amount / cartons, 4, MidpointRounding.AwayFromZero) : amount,
                UnitCost: isFree ? 0m : rate,
                LineTotal: amount,
                IsFree: isFree));
        }

        if (lines.Count == 0)
            warnings.Add("No product lines were found on this Freshco invoice.");

        return new InvoiceParseRawResult(
            SupplierHint: "Freshco Foods Victoria",
            InvoiceNumber: invoiceNumber,
            InvoiceDate: invoiceDate,
            Lines: lines,
            Warnings: warnings);
    }

    private static string CleanProductName(string name)
    {
        var cleaned = Regex.Replace(name, @"\s*-\s*\d+\s*CTN\b", "", RegexOptions.IgnoreCase).Trim();
        cleaned = Regex.Replace(cleaned, @"\s{2,}", " ");
        return cleaned;
    }

    private static IEnumerable<string> SplitLines(string fullText)
        => fullText.Replace("\r\n", "\n").Replace('\r', '\n')
            .Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
}
