using System.Globalization;
using System.Text.RegularExpressions;
using Supermarket.Application.Inventory;
using Supermarket.Application.Inventory.Interfaces;

namespace Supermarket.Infrastructure.Inventory.Invoices;

/// <summary>
/// Parses Aaha Food Wholesale / Aaha Food Warehouse tax invoices (e.g. INV00000844).
/// Qty column is cartons (UoM Box/Ctn); pack size is embedded in the description
/// as "x 20pc", "x20pc", "*20pc", etc. Received units = cartons × pack.
/// Unit price on the invoice is the carton/box price.
/// </summary>
public sealed class AahaFoodInvoiceParser : IInvoiceLineParser
{
    private static readonly Regex LineRegex = new(
        @"^(?<code>[A-Z]{1,6}\d{1,6}[A-Z0-9]*)\s+(?<name>.+?)\s+(?<uom>Box(?:es)?|Ctn(?:s)?|Carton(?:s)?|Case(?:s)?|Pkt(?:s)?|Pack(?:s)?|Bag(?:s)?|Outer(?:s)?|Each|Ea|Unit(?:s)?)\s+(?<qty>\d+)\s+(?<price>[\d,]+\.\d{2})\s+(?<gst>GST(?:\s+Free)?)\s+(?<amount>[\d,]+\.\d{2})\s*$",
        RegexOptions.Compiled | RegexOptions.CultureInvariant | RegexOptions.IgnoreCase);

    private static readonly Regex InvoiceNumberRegex = new(
        @"\b(?<num>INV\d+)\b",
        RegexOptions.Compiled | RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    private static readonly Regex InvoiceDateRegex = new(
        @"(?:Issue\s*date|Invoice\s*date)\s*(?<date>\d{1,2}/\d{1,2}/\d{4})",
        RegexOptions.Compiled | RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    public string Name => "AahaFood";

    public bool CanParse(string fullText, string? supplierName)
    {
        if (!string.IsNullOrWhiteSpace(supplierName))
        {
            if (supplierName.Contains("aaha", StringComparison.OrdinalIgnoreCase))
                return true;
        }

        if (string.IsNullOrWhiteSpace(fullText))
            return false;

        var compact = Regex.Replace(fullText, @"\s+", "");
        return compact.Contains("AahaFood", StringComparison.OrdinalIgnoreCase)
               || compact.Contains("aahafood.com.au", StringComparison.OrdinalIgnoreCase)
               || fullText.Contains("Aaha Food Warehouse", StringComparison.OrdinalIgnoreCase)
               || fullText.Contains("Aaha Food Wholesale", StringComparison.OrdinalIgnoreCase)
               || (fullText.Contains("Item ID", StringComparison.OrdinalIgnoreCase)
                   && fullText.Contains("UoM", StringComparison.OrdinalIgnoreCase)
                   && InvoiceNumberRegex.IsMatch(fullText)
                   && InvoiceDescriptionPack.TryGetMultiplierPack(fullText, out _));
    }

    public InvoiceParseRawResult Parse(string fullText)
    {
        var warnings = new List<string>();
        var lines = new List<InvoiceParseRawLine>();

        var invoiceNumber = InvoiceNumberRegex.Match(fullText) is { Success: true } inv
            ? inv.Groups["num"].Value.ToUpperInvariant()
            : null;

        string? invoiceDate = null;
        var dateMatch = InvoiceDateRegex.Match(fullText);
        if (dateMatch.Success)
            invoiceDate = dateMatch.Groups["date"].Value;
        else
        {
            // Fallback: date printed next to the invoice number (INV… dd/mm/yyyy).
            var nearInv = Regex.Match(
                fullText,
                @"\bINV\d+\s+(?<date>\d{1,2}/\d{1,2}/\d{4})\b",
                RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
            if (nearInv.Success)
                invoiceDate = nearInv.Groups["date"].Value;
        }

        foreach (var raw in SplitLines(fullText))
        {
            var line = raw.Trim();
            if (line.Length == 0 || ShouldSkip(line))
                continue;

            var match = LineRegex.Match(line);
            if (!match.Success)
                continue;

            var code = match.Groups["code"].Value.Trim();
            var name = NormalizeName(match.Groups["name"].Value);
            var uom = match.Groups["uom"].Value.Trim();
            var cartons = int.Parse(match.Groups["qty"].Value, CultureInfo.InvariantCulture);
            var cartonPrice = decimal.Parse(match.Groups["price"].Value.Replace(",", ""), CultureInfo.InvariantCulture);
            var amount = decimal.Parse(match.Groups["amount"].Value.Replace(",", ""), CultureInfo.InvariantCulture);
            var gstLabel = match.Groups["gst"].Value;
            var taxType = gstLabel.Contains("Free", StringComparison.OrdinalIgnoreCase) ? "GstFree" : "Gst";

            if (cartons <= 0 || name.Length < 2)
                continue;

            var unitsPerCarton = DetectPackSize(name);
            var receivedUnits = checked(cartons * unitsPerCarton);
            var isFree = amount == 0m;
            var unitCost = isFree || unitsPerCarton <= 0
                ? 0m
                : Math.Round(cartonPrice / unitsPerCarton, 4, MidpointRounding.AwayFromZero);

            lines.Add(new InvoiceParseRawLine(
                RawName: name,
                CleanedName: name,
                SupplierCode: code,
                UnitType: NormalizeUom(uom),
                UnitsPerCarton: unitsPerCarton,
                CartonsOrdered: cartons,
                CartonsReceived: cartons,
                ReceivedUnits: receivedUnits,
                CartonPrice: cartonPrice,
                UnitCost: unitCost,
                LineTotal: amount,
                IsFree: isFree,
                TaxType: taxType));
        }

        if (lines.Count == 0)
            warnings.Add("No product lines were found on this Aaha Food invoice.");

        return new InvoiceParseRawResult(
            SupplierHint: "Aaha Food",
            InvoiceNumber: invoiceNumber,
            InvoiceDate: invoiceDate,
            Lines: lines,
            Warnings: warnings);
    }

    internal static int DetectPackSize(string name)
        => InvoiceDescriptionPack.TryGetMultiplierPack(name, out var n) ? n : 1;

    private static string NormalizeUom(string uom)
    {
        var t = uom.Trim().ToUpperInvariant();
        if (t is "BOX" or "BOXES") return "BOX";
        if (t is "CTN" or "CTNS" or "CARTON" or "CARTONS") return "CTN";
        if (t is "CASE" or "CASES") return "CASE";
        if (t is "EA" or "EACH" or "UNIT" or "UNITS") return "EACH";
        return t;
    }

    private static string NormalizeName(string value)
        => Regex.Replace(value, @"\s{2,}", " ").Trim();

    private static bool ShouldSkip(string line)
    {
        var lower = line.ToLowerInvariant();
        return lower.StartsWith("item id", StringComparison.Ordinal)
               || lower.StartsWith("tax invoice", StringComparison.Ordinal)
               || lower.StartsWith("bill to", StringComparison.Ordinal)
               || lower.StartsWith("ship to", StringComparison.Ordinal)
               || lower.StartsWith("tax $", StringComparison.Ordinal)
               || lower.StartsWith("total", StringComparison.Ordinal)
               || lower.StartsWith("balance", StringComparison.Ordinal)
               || lower.StartsWith("how to pay", StringComparison.Ordinal)
               || lower.StartsWith("page ", StringComparison.Ordinal)
               || lower.StartsWith("view your invoice", StringComparison.Ordinal)
               || lower.StartsWith("pay online", StringComparison.Ordinal)
               || lower.StartsWith("bank deposit", StringComparison.Ordinal)
               || lower.StartsWith("aaha food", StringComparison.Ordinal);
    }

    private static IEnumerable<string> SplitLines(string fullText)
        => fullText.Replace("\r\n", "\n").Replace('\r', '\n')
            .Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
}