using System.Globalization;
using System.Text.RegularExpressions;
using Supermarket.Application.Inventory.Interfaces;

namespace Supermarket.Infrastructure.Inventory.Invoices;

/// <summary>
/// Parses CHMFOODS / Royal Gold tax invoices (e.g. ORD-#####).
/// PdfPig splits each item across lines: description (may wrap), then
/// "{line#} {qty} {rate} GST|GST Free {amount}", then optional pack-size continuations.
/// Qty and Rate are billed as-is (do not expand pack hints in the description).
/// </summary>
public sealed class ChmFoodsInvoiceParser : IInvoiceLineParser
{
    private static readonly Regex DetailRegex = new(
        @"^(?<idx>\d+)\s+(?<qty>\d+)\s+(?<rate>\d+\.\d{2})\s+(?<gst>GST(?:\s+Free)?)\s+(?<amount>\d+\.\d{2})\s*$",
        RegexOptions.Compiled | RegexOptions.CultureInvariant | RegexOptions.IgnoreCase);

    private static readonly Regex InvoiceNumberRegex = new(
        @"INVOICE\s*NO\.?\s*(?<num>ORD-\d+)",
        RegexOptions.Compiled | RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    private static readonly Regex InvoiceDateRegex = new(
        @"\bDATE\s+(?<date>\d{1,2}/\d{1,2}/\d{4})\b",
        RegexOptions.Compiled | RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    private static readonly Regex PackHintRegex = new(
        @"(?i)\b(?<n>\d+)\s*(?:IN\s+(?:A\s+)?(?:OUTER|SLEEVE|BOX|BAG)|PCS?\s+IN\s+A\s+(?:BOX|OUTER)|BOTTLES?\s+IN\s+BOX|X\s*\d+)\b",
        RegexOptions.Compiled | RegexOptions.CultureInvariant);

    public string Name => "CHMFOODS";

    public bool CanParse(string fullText, string? supplierName)
    {
        if (!string.IsNullOrWhiteSpace(supplierName))
        {
            if (supplierName.Contains("chm", StringComparison.OrdinalIgnoreCase) ||
                supplierName.Contains("royal gold", StringComparison.OrdinalIgnoreCase) ||
                supplierName.Contains("royalgold", StringComparison.OrdinalIgnoreCase))
                return true;
        }

        if (string.IsNullOrWhiteSpace(fullText))
            return false;

        var compact = Regex.Replace(fullText, @"\s+", "");
        return compact.Contains("CHMFOODS", StringComparison.OrdinalIgnoreCase)
               || compact.Contains("chmfoodsmel", StringComparison.OrdinalIgnoreCase)
               || fullText.Contains("ITEM DESCRIPTION QTY RATE GST AMOUNT", StringComparison.OrdinalIgnoreCase)
                  && InvoiceNumberRegex.IsMatch(fullText);
    }

    public InvoiceParseRawResult Parse(string fullText)
    {
        var warnings = new List<string>();
        var lines = new List<InvoiceParseRawLine>();
        var rawLines = SplitLines(fullText);

        var invoiceNumber = InvoiceNumberRegex.Match(fullText) is { Success: true } inv
            ? inv.Groups["num"].Value
            : null;
        var invoiceDate = InvoiceDateRegex.Match(fullText) is { Success: true } dt
            ? dt.Groups["date"].Value
            : null;

        var pendingName = new List<string>();
        for (var i = 0; i < rawLines.Count; i++)
        {
            var line = rawLines[i];
            if (ShouldSkip(line))
            {
                // Page headers mid-document should not wipe the current product name buffer
                // unless we are clearly between items (empty pending is fine).
                if (IsTableHeader(line))
                    pendingName.Clear();
                continue;
            }

            var detail = DetailRegex.Match(line);
            if (!detail.Success)
            {
                pendingName.Add(line);
                continue;
            }

            var qty = int.Parse(detail.Groups["qty"].Value, CultureInfo.InvariantCulture);
            var unitCost = decimal.Parse(detail.Groups["rate"].Value, CultureInfo.InvariantCulture);
            var amount = decimal.Parse(detail.Groups["amount"].Value, CultureInfo.InvariantCulture);
            var gstLabel = detail.Groups["gst"].Value;
            var taxType = gstLabel.Contains("Free", StringComparison.OrdinalIgnoreCase) ? "GstFree" : "Gst";
            if (qty <= 0)
            {
                pendingName.Clear();
                continue;
            }

            // Append wrapped pack-size fragments that sit after the qty/rate row.
            var j = i + 1;
            while (j < rawLines.Count && IsContinuation(rawLines[j]))
            {
                pendingName.Add(rawLines[j]);
                j++;
            }

            var name = NormalizeName(string.Join(' ', pendingName));
            pendingName.Clear();
            i = j - 1;

            if (name.Length < 3)
            {
                warnings.Add($"Skipped line #{detail.Groups["idx"].Value}: missing product description.");
                continue;
            }

            var isFree = amount == 0m;
            var unitsPerCarton = DetectUnitsPerCarton(name);

            lines.Add(new InvoiceParseRawLine(
                RawName: name,
                CleanedName: name,
                SupplierCode: null,
                UnitType: null,
                UnitsPerCarton: unitsPerCarton,
                CartonsOrdered: qty,
                CartonsReceived: qty,
                ReceivedUnits: qty,
                CartonPrice: unitCost,
                UnitCost: isFree ? 0m : unitCost,
                LineTotal: amount,
                IsFree: isFree,
                TaxType: taxType));
        }

        if (lines.Count == 0)
            warnings.Add("No product lines were found on this CHMFOODS / Royal Gold invoice.");

        return new InvoiceParseRawResult(
            SupplierHint: "CHMFOODS / Royal Gold",
            InvoiceNumber: invoiceNumber,
            InvoiceDate: invoiceDate,
            Lines: lines,
            Warnings: warnings);
    }

    internal static bool IsContinuation(string line)
    {
        if (string.IsNullOrWhiteSpace(line) || ShouldSkip(line) || DetailRegex.IsMatch(line))
            return false;

        var trimmed = line.Trim();
        if (trimmed.Length == 0)
            return false;

        // Fragments that continue the previous description after the numbers row.
        if (char.IsLower(trimmed[0]))
            return true;

        if (Regex.IsMatch(trimmed, @"^[A-Za-z0-9./x\-]+\)$", RegexOptions.CultureInvariant))
            return true;

        if (Regex.IsMatch(
                trimmed,
                @"^(?i)(IN\s+)?(A\s+)?(BOX|OUTER|SLEEVE|BAG|MASTER\s+BAG|BOTTLES?\s+IN\s+BOX)\.?$"))
            return true;

        if (Regex.IsMatch(trimmed, @"^(?i)(BAG|BOX|OUTER|SLEEVE)$"))
            return true;

        return false;
    }

    private static int DetectUnitsPerCarton(string name)
    {
        var m = PackHintRegex.Match(name);
        if (m.Success && int.TryParse(m.Groups["n"].Value, out var n) && n > 1)
            return n;
        return 1;
    }

    private static string NormalizeName(string value)
    {
        var cleaned = Regex.Replace(value, @"\s{2,}", " ").Trim();
        // Drop trailing pack-count chatter duplicated after the title when still readable.
        return cleaned;
    }

    private static bool ShouldSkip(string line)
    {
        if (string.IsNullOrWhiteSpace(line))
            return true;
        if (IsTableHeader(line))
            return true;

        var lower = line.Trim().ToLowerInvariant();
        return lower.StartsWith("subtotal", StringComparison.Ordinal)
               || lower.StartsWith("total", StringComparison.Ordinal)
               || lower.StartsWith("gst ", StringComparison.Ordinal)
               || lower == "gst"
               || lower.StartsWith("current invoice", StringComparison.Ordinal)
               || lower.StartsWith("bank details", StringComparison.Ordinal)
               || lower.StartsWith("account ", StringComparison.Ordinal)
               || lower.StartsWith("bsb:", StringComparison.Ordinal)
               || lower.StartsWith("for enquiries", StringComparison.Ordinal)
               || lower.StartsWith("page ", StringComparison.Ordinal)
               || lower.StartsWith("tax invoice", StringComparison.Ordinal)
               || lower.StartsWith("invoice to", StringComparison.Ordinal)
               || lower.StartsWith("ship to", StringComparison.Ordinal)
               || lower.StartsWith("due date", StringComparison.Ordinal)
               || lower.StartsWith("terms ", StringComparison.Ordinal)
               || lower.StartsWith("balance ", StringComparison.Ordinal)
               || lower.StartsWith("chmfoods", StringComparison.Ordinal)
               || lower.StartsWith("abn ", StringComparison.Ordinal)
               || lower.StartsWith("aud ", StringComparison.Ordinal)
               || lower == "aud"
               || Regex.IsMatch(lower, @"^\+?\d[\d\s\-]+$"); // phone-only
    }

    private static bool IsTableHeader(string line)
        => line.Contains("ITEM DESCRIPTION", StringComparison.OrdinalIgnoreCase)
           && line.Contains("QTY", StringComparison.OrdinalIgnoreCase);

    private static List<string> SplitLines(string fullText)
        => fullText.Replace("\r\n", "\n").Replace('\r', '\n')
            .Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .ToList();
}
