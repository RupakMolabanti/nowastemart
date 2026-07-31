using System.Globalization;
using System.Text.RegularExpressions;
using Supermarket.Application.Inventory.Interfaces;

namespace Supermarket.Infrastructure.Inventory.Invoices;

/// <summary>
/// Parses Sabrini Foods invoices.
/// Row: category (1–3 letters) | item code | description | qty | Ctn Of N / Each | money columns
/// Money: $list [$disc] $net $unit $amount  (4 without discount, 5 with DISC./UOM)
/// Received units = qty × pack (or qty when pack is Each).
/// </summary>
public sealed class SabriniInvoiceParser : IInvoiceLineParser
{
    private static readonly Regex LineRegex = new(
        @"^(?<cat>[A-Z]{1,3})\s+(?<code>[A-Z0-9]+)\s+(?<name>.+?)\s+(?<qty>\d+)\s+(?:Ctn Of (?<pack>\d+)|Each)\s+(?<money>(?:\$[\d,]+\.\d{2}\s*){4,5})(?:\s+(?<expiry>\d{1,2}[/-]\d{1,2}[/-]\d{4}))?\s*$",
        RegexOptions.Compiled | RegexOptions.CultureInvariant | RegexOptions.IgnoreCase);

    private static readonly Regex MoneyTokenRegex = new(
        @"\$([\d,]+\.\d{2})",
        RegexOptions.Compiled | RegexOptions.CultureInvariant);

    private static readonly Regex InvoiceNumberRegex = new(
        @"\b(?<num>IS\d+)\b",
        RegexOptions.Compiled | RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    private static readonly Regex InvoiceDateRegex = new(
        @"\bIS\d+\s+(?<date>\d{1,2}/\d{1,2}/\d{4})\b",
        RegexOptions.Compiled | RegexOptions.CultureInvariant);

    private static readonly Regex ProductDiscountLineRegex = new(
        @"^Discount\s*-",
        RegexOptions.Compiled | RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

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

            // Product-level discount rows (not the footer "DISCOUNT $… AUD").
            if (ProductDiscountLineRegex.IsMatch(line))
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
                line.StartsWith("Notes:", StringComparison.OrdinalIgnoreCase) ||
                line.StartsWith("DISCOUNT", StringComparison.OrdinalIgnoreCase) ||
                line.StartsWith("Banking Details", StringComparison.OrdinalIgnoreCase))
                continue;

            var match = LineRegex.Match(line);
            if (!match.Success)
                continue;

            var moneyTokens = MoneyTokenRegex.Matches(match.Groups["money"].Value);
            if (moneyTokens.Count is not (4 or 5))
                continue;

            // 4: list, net, unit, amount
            // 5: list, disc, net, unit, amount
            var netIx = moneyTokens.Count == 5 ? 2 : 1;
            var unitIx = moneyTokens.Count == 5 ? 3 : 2;
            var amountIx = moneyTokens.Count - 1;

            var code = match.Groups["code"].Value.Trim();
            var name = NormalizeSpacedWords(match.Groups["name"].Value.Trim());
            var qty = int.Parse(match.Groups["qty"].Value, CultureInfo.InvariantCulture);
            var packGroup = match.Groups["pack"];
            var unitsPerCarton = packGroup.Success
                ? int.Parse(packGroup.Value, CultureInfo.InvariantCulture)
                : 1;
            var net = ParseMoney(moneyTokens[netIx].Groups[1].Value);
            var unitCost = ParseMoney(moneyTokens[unitIx].Groups[1].Value);
            var amount = ParseMoney(moneyTokens[amountIx].Groups[1].Value);
            DateOnly? expiry = null;
            if (match.Groups["expiry"].Success
                && DateOnly.TryParseExact(
                    match.Groups["expiry"].Value.Replace('-', '/'),
                    ["d/M/yyyy", "dd/MM/yyyy", "d/MM/yyyy", "dd/M/yyyy"],
                    CultureInfo.InvariantCulture,
                    DateTimeStyles.None,
                    out var parsedExpiry))
            {
                expiry = parsedExpiry;
            }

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
                CartonPrice: packGroup.Success ? net : unitCost,
                UnitCost: isFree ? 0m : unitCost,
                LineTotal: amount,
                IsFree: isFree,
                ExpiryDate: expiry));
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
    /// PdfPig sometimes splits words ("Ur id", "Dar k", "Cr ushed", "Cor iander"). Rejoin letter fragments.
    /// </summary>
    internal static string NormalizeSpacedWords(string value)
    {
        var cleaned = value;
        // Join letter-only mid-word splits (avoid turning "20 kg" into "20kg").
        // Up to 6 letters covers fragments like "ushed" / "iander".
        // Use (?![a-z]) instead of \b so "Sabr ini340gm" → "Sabrini340gm" (digit is a word char).
        string previous;
        do
        {
            previous = cleaned;
            cleaned = Regex.Replace(cleaned, @"(?<=[A-Za-z]{2,})\s+([a-z]{1,6})(?![a-z])", "$1");
        } while (cleaned != previous);

        return Regex.Replace(cleaned, @"\s{2,}", " ").Trim();
    }

    private static decimal ParseMoney(string raw)
        => decimal.Parse(raw.Replace(",", ""), CultureInfo.InvariantCulture);

    private static IEnumerable<string> SplitLines(string fullText)
        => fullText.Replace("\r\n", "\n").Replace('\r', '\n')
            .Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
}
