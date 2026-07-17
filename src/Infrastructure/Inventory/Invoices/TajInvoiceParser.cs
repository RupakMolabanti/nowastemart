using System.Globalization;
using System.Text.RegularExpressions;
using Supermarket.Application.Inventory.Interfaces;

namespace Supermarket.Infrastructure.Inventory.Invoices;

/// <summary>
/// Parses Taj Indian Foods invoices.
/// Columns: Cartons | Units | Description | Unit/Carton prices | Disc% | Disc price | Tax | Amount.
/// PdfPig often drops mid-row prices; we always take Units + Disc price + Amount from the product row.
/// </summary>
public sealed class TajInvoiceParser : IInvoiceLineParser
{
    private static readonly Regex ProductStartRegex = new(
        @"^(?<cartons>\d+\.\d{2})\s+(?<units>\d+)\s+(?<rest>.+)$",
        RegexOptions.Compiled | RegexOptions.CultureInvariant);

    private static readonly Regex TrailingPricesRegex = new(
        @"^(?<prefix>.+?)\s+(?<discPct>\d+(?:\.\d+)%)\s+(?<discPrice>\d+\.\d{2})(?:\s+(?<tax>\d+%))?\s+(?<amount>\d+\.\d{2})\s*$",
        RegexOptions.Compiled | RegexOptions.CultureInvariant);

    private static readonly Regex LeadingUnitCartonPricesRegex = new(
        @"^(?<name>.+?)\s+(?<unitPrice>\d+\.\d{2})\s+(?<cartonPrice>\d+\.\d{2})\s*$",
        RegexOptions.Compiled | RegexOptions.CultureInvariant);

    private static readonly Regex InvoiceNumberRegex = new(
        @"Invoice\s*No:\s*(?<num>INV-?\d+)",
        RegexOptions.Compiled | RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    private static readonly Regex InvoiceDateRegex = new(
        @"Invoice\s*Date:\s*(?<date>\d{1,2}/\d{1,2}/\d{4})",
        RegexOptions.Compiled | RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    private static readonly Regex PackHintRegex = new(
        @"\b(?<n>\d+)\s*(?:PKT|PkT|Pkt|Pce|JAR|CTN|ctn)\b",
        RegexOptions.Compiled | RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    public string Name => "Taj";

    public bool CanParse(string fullText, string? supplierName)
    {
        if (!string.IsNullOrWhiteSpace(supplierName) &&
            (supplierName.Contains("taj", StringComparison.OrdinalIgnoreCase) ||
             supplierName.Contains("indian foods", StringComparison.OrdinalIgnoreCase)))
            return true;

        return fullText.Contains("Taj Indian Foods", StringComparison.OrdinalIgnoreCase)
               || fullText.Contains("indianfoods.com.au", StringComparison.OrdinalIgnoreCase);
    }

    public InvoiceParseRawResult Parse(string fullText)
    {
        var warnings = new List<string>();
        var lines = new List<InvoiceParseRawLine>();

        var invoiceNumber = InvoiceNumberRegex.Match(fullText) is { Success: true } inv
            ? inv.Groups["num"].Value
            : null;
        var invoiceDate = InvoiceDateRegex.Match(fullText) is { Success: true } dt
            ? dt.Groups["date"].Value
            : null;

        foreach (var raw in SplitLines(fullText))
        {
            var line = raw.Trim();
            if (line.Length == 0)
                continue;

            if (line.StartsWith("Cartons", StringComparison.OrdinalIgnoreCase) ||
                line.StartsWith("Notes:", StringComparison.OrdinalIgnoreCase) ||
                line.Contains("Total Cartons", StringComparison.OrdinalIgnoreCase) ||
                line.StartsWith("Payments", StringComparison.OrdinalIgnoreCase) ||
                line.StartsWith("Total balance", StringComparison.OrdinalIgnoreCase) ||
                line.StartsWith("Before Tax", StringComparison.OrdinalIgnoreCase) ||
                line.StartsWith("Taj Indian", StringComparison.OrdinalIgnoreCase))
                continue;

            var start = ProductStartRegex.Match(line);
            if (!start.Success)
                continue;

            var trailing = TrailingPricesRegex.Match(start.Groups["rest"].Value.Trim());
            if (!trailing.Success)
                continue;

            var cartons = decimal.Parse(start.Groups["cartons"].Value, CultureInfo.InvariantCulture);
            var units = int.Parse(start.Groups["units"].Value, CultureInfo.InvariantCulture);
            var discPrice = decimal.Parse(trailing.Groups["discPrice"].Value, CultureInfo.InvariantCulture);
            var amount = decimal.Parse(trailing.Groups["amount"].Value, CultureInfo.InvariantCulture);
            var prefix = trailing.Groups["prefix"].Value.Trim();

            // Drop optional leading unit/carton prices and promo comments (e.g. 5+1).
            var name = prefix;
            var leadingPrices = LeadingUnitCartonPricesRegex.Match(prefix);
            if (leadingPrices.Success)
                name = leadingPrices.Groups["name"].Value.Trim();

            name = Regex.Replace(name, @"\s+\d+\+\d+\s*$", "").Trim();
            if (name.Length == 0)
                continue;

            var cartonsReceived = (int)Math.Round(cartons, MidpointRounding.AwayFromZero);
            var unitsPerCarton = cartonsReceived > 0 ? Math.Max(1, units / cartonsReceived) : units;
            var packHint = PackHintRegex.Match(name);
            if (packHint.Success && int.TryParse(packHint.Groups["n"].Value, out var hinted) && hinted > 0)
                unitsPerCarton = hinted;

            var isFree = amount == 0m;
            lines.Add(new InvoiceParseRawLine(
                RawName: name,
                CleanedName: CleanProductName(name),
                SupplierCode: null,
                UnitType: "UNIT",
                UnitsPerCarton: unitsPerCarton,
                CartonsOrdered: cartonsReceived,
                CartonsReceived: cartonsReceived,
                ReceivedUnits: units,
                CartonPrice: cartonsReceived > 0 ? Math.Round(amount / cartonsReceived, 4, MidpointRounding.AwayFromZero) : amount,
                UnitCost: isFree ? 0m : discPrice,
                LineTotal: amount,
                IsFree: isFree));
        }

        if (lines.Count == 0)
            warnings.Add("No product lines were found on this Taj invoice.");

        return new InvoiceParseRawResult(
            SupplierHint: "Taj Indian Foods",
            InvoiceNumber: invoiceNumber,
            InvoiceDate: invoiceDate,
            Lines: lines,
            Warnings: warnings);
    }

    private static string CleanProductName(string name)
    {
        // Keep size/pack wording for matching; just normalize whitespace.
        return Regex.Replace(name.Trim(), @"\s{2,}", " ");
    }

    private static IEnumerable<string> SplitLines(string fullText)
        => fullText.Replace("\r\n", "\n").Replace('\r', '\n')
            .Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
}
