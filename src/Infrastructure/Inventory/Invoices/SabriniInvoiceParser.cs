using System.Globalization;
using System.Text.RegularExpressions;
using Supermarket.Application.Inventory.Interfaces;

namespace Supermarket.Infrastructure.Inventory.Invoices;

/// <summary>
/// Parses Sabrini Foods invoices.
/// Row: category code | item code | description | qty | Ctn Of N / Each | $list $net $unit $amount
/// Received units = qty × pack (or qty when pack is Each).
/// </summary>
public sealed class SabriniInvoiceParser : IInvoiceLineParser
{
    private static readonly Regex LineRegex = new(
        @"^(?<cat>[A-Z])\s+(?<code>[A-Z0-9]+)\s+(?<name>.+?)\s+(?<qty>\d+)\s+(?:Ctn Of (?<pack>\d+)|Each)\s+\$(?<list>[\d,]+\.\d{2})\s+\$(?<net>[\d,]+\.\d{2})\s+\$(?<unit>[\d,]+\.\d{2})\s+\$(?<amount>[\d,]+\.\d{2})\s*$",
        RegexOptions.Compiled | RegexOptions.CultureInvariant | RegexOptions.IgnoreCase);

    private static readonly Regex InvoiceNumberRegex = new(
        @"\b(?<num>IS\d+)\b",
        RegexOptions.Compiled | RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    private static readonly Regex InvoiceDateRegex = new(
        @"\bIS\d+\s+(?<date>\d{1,2}/\d{1,2}/\d{4})\b",
        RegexOptions.Compiled | RegexOptions.CultureInvariant);

    public string Name => "Sabrini";

    public bool CanParse(string fullText, string? supplierName)
    {
        if (!string.IsNullOrWhiteSpace(supplierName) &&
            supplierName.Contains("sabrini", StringComparison.OrdinalIgnoreCase))
            return true;

        // PdfPig sometimes inserts spaces inside words (e.g. "sabr ini").
        var compact = Regex.Replace(fullText, @"\s+", "");
        return compact.Contains("SabriniFoods", StringComparison.OrdinalIgnoreCase)
               || compact.Contains("sabrinifoods.com", StringComparison.OrdinalIgnoreCase)
               || fullText.Contains("Ctn Of ", StringComparison.OrdinalIgnoreCase)
                  && fullText.Contains("ITEM CODE", StringComparison.OrdinalIgnoreCase);
    }

    public InvoiceParseRawResult Parse(string fullText)
    {
        var warnings = new List<string>();
        var lines = new List<InvoiceParseRawLine>();
        var skippedDiscount = 0;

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

            if (line.StartsWith("Discount", StringComparison.OrdinalIgnoreCase))
            {
                skippedDiscount++;
                continue;
            }

            if (line.StartsWith("ITEM CODE", StringComparison.OrdinalIgnoreCase) ||
                line.StartsWith("TAX INVOICE", StringComparison.OrdinalIgnoreCase) ||
                line.StartsWith("Bill To", StringComparison.OrdinalIgnoreCase) ||
                line.StartsWith("Ship To", StringComparison.OrdinalIgnoreCase) ||
                line.StartsWith("SUBTOTAL", StringComparison.OrdinalIgnoreCase) ||
                line.StartsWith("AMOUNT DUE", StringComparison.OrdinalIgnoreCase) ||
                line.StartsWith("TOTAL WEIGHT", StringComparison.OrdinalIgnoreCase) ||
                line.StartsWith("Returns Policy", StringComparison.OrdinalIgnoreCase) ||
                line.StartsWith("Page No", StringComparison.OrdinalIgnoreCase) ||
                line.StartsWith("Notes:", StringComparison.OrdinalIgnoreCase))
                continue;

            var match = LineRegex.Match(line);
            if (!match.Success)
                continue;

            var code = match.Groups["code"].Value.Trim();
            var name = NormalizeSpacedWords(match.Groups["name"].Value.Trim());
            var qty = int.Parse(match.Groups["qty"].Value, CultureInfo.InvariantCulture);
            var packGroup = match.Groups["pack"];
            var unitsPerCarton = packGroup.Success
                ? int.Parse(packGroup.Value, CultureInfo.InvariantCulture)
                : 1;
            var unitCost = decimal.Parse(match.Groups["unit"].Value.Replace(",", ""), CultureInfo.InvariantCulture);
            var amount = decimal.Parse(match.Groups["amount"].Value.Replace(",", ""), CultureInfo.InvariantCulture);

            if (qty <= 0)
                continue;

            var receivedUnits = packGroup.Success ? checked(qty * unitsPerCarton) : qty;
            var isFree = amount == 0m;

            lines.Add(new InvoiceParseRawLine(
                RawName: name,
                CleanedName: name,
                SupplierCode: code,
                UnitType: packGroup.Success ? "CTN" : "EACH",
                UnitsPerCarton: unitsPerCarton,
                CartonsOrdered: qty,
                CartonsReceived: qty,
                ReceivedUnits: receivedUnits,
                CartonPrice: packGroup.Success
                    ? decimal.Parse(match.Groups["net"].Value.Replace(",", ""), CultureInfo.InvariantCulture)
                    : unitCost,
                UnitCost: isFree ? 0m : unitCost,
                LineTotal: amount,
                IsFree: isFree));
        }

        if (skippedDiscount > 0)
            warnings.Add($"Skipped {skippedDiscount} discount line(s).");
        if (lines.Count == 0)
            warnings.Add("No product lines were found on this Sabrini invoice.");

        return new InvoiceParseRawResult(
            SupplierHint: "Sabrini Foods",
            InvoiceNumber: invoiceNumber,
            InvoiceDate: invoiceDate,
            Lines: lines,
            Warnings: warnings);
    }

    /// <summary>
    /// PdfPig sometimes splits words ("Ur id", "Dar k", "Masur i"). Rejoin letter fragments.
    /// </summary>
    internal static string NormalizeSpacedWords(string value)
    {
        var cleaned = value;
        // Join letter-only mid-word splits (avoid turning "20 kg" into "20kg").
        cleaned = Regex.Replace(cleaned, @"(?<=[A-Za-z])\s+([a-z]{1,3})\b", "$1");
        return Regex.Replace(cleaned, @"\s{2,}", " ").Trim();
    }

    private static IEnumerable<string> SplitLines(string fullText)
        => fullText.Replace("\r\n", "\n").Replace('\r', '\n')
            .Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
}
