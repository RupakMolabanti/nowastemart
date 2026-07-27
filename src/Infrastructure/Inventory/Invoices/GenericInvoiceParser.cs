using System.Globalization;
using System.Text.RegularExpressions;
using Supermarket.Application.Inventory;
using Supermarket.Application.Inventory.Interfaces;

namespace Supermarket.Infrastructure.Inventory.Invoices;

/// <summary>
/// Best-effort fallback for unknown supplier invoices.
/// Maps common header synonyms (Description/Qty/Rate/Amount) when present,
/// otherwise heuristically extracts name + qty + money amounts from each row.
/// Always intended for owner review — never preferred over dedicated parsers.
/// </summary>
public sealed class GenericInvoiceParser : IInvoiceLineParser
{
    public const string ParserName = "Generic";

    private static readonly Regex MoneyRegex = new(
        @"\$?(?<m>\d{1,3}(?:,\d{3})*\.\d{2}|\d+\.\d{2})",
        RegexOptions.Compiled | RegexOptions.CultureInvariant);

    private static readonly Regex PackParenRegex = new(
        @"\((?<n>\d+)\s*(?:PKT|PkT|JAR|BKT|BTL|PC|PCE|PCS)?\)",
        RegexOptions.Compiled | RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    private static readonly Regex PackCtnOfRegex = new(
        @"\bCtn\s+Of\s+(?<n>\d+)\b",
        RegexOptions.Compiled | RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    private static readonly Regex PackInlineRegex = new(
        @"\b(?<n>\d+)\s*(?:PKT|PkT|Pkt|Pce|JAR|CTN)\b",
        RegexOptions.Compiled | RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    private static readonly Regex InvoiceNumberRegex = new(
        @"Invoice\s*(?:No\.?|#|Number)?\s*[:\-]?\s*(?<num>[A-Z]{0,3}-?\d{3,})",
        RegexOptions.Compiled | RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    private static readonly Regex InvoiceDateRegex = new(
        @"(?:Invoice\s*Date|Date)\s*[:\-]?\s*(?<date>\d{1,2}[/\-]\d{1,2}[/\-]\d{2,4})",
        RegexOptions.Compiled | RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    private static readonly string[] DescriptionSynonyms =
    [
        "description", "product description", "product", "item", "item description", "particulars", "goods"
    ];

    private static readonly string[] QtySynonyms =
    [
        "qty", "quantity", "units", "unit qty", "shipped", "received"
    ];

    private static readonly string[] UnitCostSynonyms =
    [
        "rate", "unit price", "unit cost", "price", "net price", "disc. price", "disc price"
    ];

    private static readonly string[] AmountSynonyms =
    [
        "amount", "line amount", "line total", "ext", "extended", "net amount", "total"
    ];

    private static readonly string[] SkipPrefixes =
    [
        "subtotal", "total", "gst", "tax", "freight", "balance", "amount due", "page ",
        "invoice", "bill to", "ship to", "sold ", "terms", "notes", "thank you",
        "description qty", "item code", "cartons units", "payments", "bank:", "abn",
        "phone", "email", "web site", "receiver", "********", "continued", "discount -"
    ];

    public string Name => ParserName;

    /// <summary>Fallback only — dedicated parsers must be tried first.</summary>
    public bool IsFallback => true;

    public bool CanParse(string fullText, string? supplierName)
    {
        // Never claim identity from supplier dropdown alone.
        if (string.IsNullOrWhiteSpace(fullText))
            return false;

        var lines = SplitLines(fullText);
        if (lines.Count < 3)
            return false;

        var moneyLines = lines.Count(l => MoneyRegex.IsMatch(l) && HasLetter(l));
        return moneyLines >= 2 || FindHeaderIndex(lines) >= 0;
    }

    public InvoiceParseRawResult Parse(string fullText)
    {
        var warnings = new List<string>
        {
            "Used best-effort generic invoice parsing — please review every line (qty, cost, barcode, expiry)."
        };
        var lines = new List<InvoiceParseRawLine>();
        var rawLines = SplitLines(fullText);

        var invoiceNumber = InvoiceNumberRegex.Match(fullText) is { Success: true } inv
            ? inv.Groups["num"].Value
            : null;
        var invoiceDate = InvoiceDateRegex.Match(fullText) is { Success: true } dt
            ? dt.Groups["date"].Value
            : null;

        var headerIndex = FindHeaderIndex(rawLines);
        if (headerIndex >= 0)
            warnings.Add($"Detected a product table header near: “{Truncate(rawLines[headerIndex], 80)}”.");

        var start = headerIndex >= 0 ? headerIndex + 1 : 0;
        for (var i = start; i < rawLines.Count; i++)
        {
            var line = rawLines[i];
            if (ShouldSkip(line))
                continue;

            var parsed = TryParseRow(line);
            if (parsed is null)
                continue;

            lines.Add(parsed);
        }

        // If header-anchored pass found nothing, scan the whole document.
        if (lines.Count == 0 && headerIndex >= 0)
        {
            warnings.Add("Header was found but row layout did not match; scanned all lines instead.");
            foreach (var line in rawLines)
            {
                if (ShouldSkip(line))
                    continue;
                var parsed = TryParseRow(line);
                if (parsed is not null)
                    lines.Add(parsed);
            }
        }

        if (lines.Count == 0)
            warnings.Add("No product-like lines could be extracted from this PDF.");

        return new InvoiceParseRawResult(
            SupplierHint: "Unknown supplier",
            InvoiceNumber: invoiceNumber,
            InvoiceDate: invoiceDate,
            Lines: lines,
            Warnings: warnings);
    }

    internal static InvoiceParseRawLine? TryParseRow(string line)
    {
        if (string.IsNullOrWhiteSpace(line) || !HasLetter(line))
            return null;

        var moneyMatches = MoneyRegex.Matches(line);
        if (moneyMatches.Count == 0)
            return null;

        var amounts = moneyMatches
            .Select(m => decimal.Parse(m.Groups["m"].Value.Replace(",", ""), CultureInfo.InvariantCulture))
            .ToList();

        // Ignore rows that are only money/totals with almost no product text.
        var firstMoneyIndex = moneyMatches[0].Index;
        var nameRegion = line[..firstMoneyIndex].Trim();
        if (nameRegion.Length < 3)
            return null;

        // Drop trailing unit words glued before prices: "12 PKT 12.75"
        // Prefer "... Box 1" / "... 1" at the end so "x 20pc" is not mistaken for qty.
        var qty = 0;
        var unitType = (string?)null;
        string rawName;
        var trailingCartonQty = Regex.Match(
            nameRegion,
            @"^(?<name>.+?)\s+(?<unit>Box(?:es)?|Ctn(?:s)?|Carton(?:s)?|Case(?:s)?|Outer(?:s)?|Pkt(?:s)?|Pack(?:s)?|Bag(?:s)?|Each|Ea|Unit(?:s)?)\s+(?<qty>\d{1,5})\s*$",
            RegexOptions.CultureInvariant | RegexOptions.IgnoreCase);
        var trailingQty = Regex.Match(
            nameRegion,
            @"^(?<name>.+?)\s+(?<qty>\d{1,5})(?:\s+(?<unit>[A-Za-z]{1,8}))?\s*$",
            RegexOptions.CultureInvariant);

        if (trailingCartonQty.Success && trailingCartonQty.Groups["name"].Value.Trim().Length >= 3)
        {
            rawName = trailingCartonQty.Groups["name"].Value.Trim();
            qty = int.Parse(trailingCartonQty.Groups["qty"].Value, CultureInfo.InvariantCulture);
            unitType = trailingCartonQty.Groups["unit"].Value.ToUpperInvariant();
        }
        else if (trailingQty.Success
                 && trailingQty.Groups["name"].Value.Trim().Length >= 3
                 && !InvoiceDescriptionPack.TryGetMultiplierPack(trailingQty.Groups["name"].Value, out _)
                 && !LooksLikePackMultiplierQty(trailingQty))
        {
            rawName = trailingQty.Groups["name"].Value.Trim();
            qty = int.Parse(trailingQty.Groups["qty"].Value, CultureInfo.InvariantCulture);
            if (trailingQty.Groups["unit"].Success)
                unitType = trailingQty.Groups["unit"].Value.ToUpperInvariant();
        }
        else
        {
            // Qty may sit after part of the name: take last integer before money as qty.
            // Skip integers that belong to "x 20pc" / "*12" pack multipliers.
            var intMatches = Regex.Matches(nameRegion, @"\b(\d{1,5})\b");
            Match? chosen = null;
            for (var i = intMatches.Count - 1; i >= 0; i--)
            {
                var candidate = intMatches[i];
                if (IsInsidePackMultiplier(nameRegion, candidate.Index))
                    continue;
                chosen = candidate;
                break;
            }

            if (chosen is not null)
            {
                qty = int.Parse(chosen.Groups[1].Value, CultureInfo.InvariantCulture);
                rawName = nameRegion[..chosen.Index].Trim();
                // Optional UoM immediately before qty: "Box 1"
                var uomBefore = Regex.Match(
                    rawName,
                    @"^(?<name>.+?)\s+(?<unit>Box(?:es)?|Ctn(?:s)?|Carton(?:s)?|Case(?:s)?|Outer(?:s)?|Pkt(?:s)?|Pack(?:s)?|Bag(?:s)?|Each|Ea)\s*$",
                    RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
                if (uomBefore.Success && uomBefore.Groups["name"].Value.Trim().Length >= 3)
                {
                    unitType = uomBefore.Groups["unit"].Value.ToUpperInvariant();
                    rawName = uomBefore.Groups["name"].Value.Trim();
                }

                if (rawName.Length < 3)
                {
                    rawName = nameRegion;
                    qty = 0;
                }
            }
            else
            {
                rawName = nameRegion;
            }
        }

        rawName = Regex.Replace(rawName, @"\s{2,}", " ").Trim();
        if (rawName.Length < 3 || LooksLikeHeader(rawName) || LooksLikeTotalLabel(rawName))
            return null;

        // Prefer last amount as line total; previous as unit cost when present.
        var lineTotal = amounts[^1];
        decimal unitCost;
        if (amounts.Count >= 2)
        {
            // Common layouts: [... unitCost, lineTotal] or [list, net, unit, amount]
            // Prefer a value that looks like unit cost (smaller than total when qty > 1).
            unitCost = amounts[^2];
            if (amounts.Count >= 3)
            {
                // Sabrini-like: list, net, unit, amount — unit is third-from-end when 4 money cols.
                var candidate = amounts[^3];
                if (qty > 1 && candidate * qty == lineTotal)
                    unitCost = candidate;
                else if (qty > 1 && unitCost * qty != lineTotal && amounts.Any(a => a * qty == lineTotal))
                    unitCost = amounts.First(a => a * qty == lineTotal);
            }
        }
        else
        {
            unitCost = qty > 0 ? Math.Round(lineTotal / qty, 4, MidpointRounding.AwayFromZero) : lineTotal;
        }

        if (qty <= 0)
        {
            // Infer qty from total / unit when clean.
            if (unitCost > 0 && lineTotal > 0 && lineTotal % unitCost == 0)
            {
                var inferred = (int)(lineTotal / unitCost);
                if (inferred is >= 1 and <= 10_000)
                    qty = inferred;
            }

            if (qty <= 0)
                qty = 1;
        }

        var unitsPerCarton = DetectUnitsPerCarton(rawName, qty);
        var cartons = unitsPerCarton > 0 && unitsPerCarton != qty
            ? Math.Max(1, (int)Math.Round((decimal)qty / unitsPerCarton))
            : 1;

        // If pack size found and qty looks like cartons (small), expand to units.
        var packOnly = PackCtnOfRegex.Match(line);
        var receivedUnits = qty;
        var cartonPrice = cartons > 0 ? Math.Round(lineTotal / cartons, 4, MidpointRounding.AwayFromZero) : lineTotal;
        if (packOnly.Success && int.TryParse(packOnly.Groups["n"].Value, out var pack) && pack > 1)
        {
            // Pattern: "1 Ctn Of 15" — qty is cartons.
            var ctnQtyMatch = Regex.Match(line, @"\b(?<c>\d+)\s+Ctn\s+Of\s+\d+", RegexOptions.IgnoreCase);
            if (ctnQtyMatch.Success)
            {
                var cartonsReceived = int.Parse(ctnQtyMatch.Groups["c"].Value, CultureInfo.InvariantCulture);
                receivedUnits = cartonsReceived * pack;
                cartons = cartonsReceived;
                unitsPerCarton = pack;
                cartonPrice = cartons > 0 ? Math.Round(lineTotal / cartons, 4, MidpointRounding.AwayFromZero) : lineTotal;
                // Prefer explicit unit price column if amount/pack math fits.
                if (amounts.Count >= 3)
                {
                    var maybeUnit = amounts[^2];
                    if (maybeUnit * receivedUnits == lineTotal || Math.Abs(maybeUnit * receivedUnits - lineTotal) < 0.02m)
                        unitCost = maybeUnit;
                }
            }
        }
        else if (InvoiceDescriptionPack.TryExpandCartonQty(
                     rawName, qty, unitCost, lineTotal, unitType,
                     out var expCartons, out var expPack, out var expReceived, out var expCartonPrice, out var expUnitCost))
        {
            cartons = expCartons;
            unitsPerCarton = expPack;
            receivedUnits = expReceived;
            cartonPrice = expCartonPrice;
            unitCost = expUnitCost;
        }

        var isFree = lineTotal == 0m;
        if (isFree)
            unitCost = 0m;

        return new InvoiceParseRawLine(
            RawName: rawName,
            CleanedName: rawName,
            SupplierCode: null,
            UnitType: unitType,
            UnitsPerCarton: unitsPerCarton,
            CartonsOrdered: cartons,
            CartonsReceived: cartons,
            ReceivedUnits: receivedUnits,
            CartonPrice: cartonPrice,
            UnitCost: unitCost,
            LineTotal: lineTotal,
            IsFree: isFree);
    }

    private static bool LooksLikePackMultiplierQty(Match trailingQty)
    {
        // "… x 20pc" captured as qty=20 unit=pc — not a real qty column.
        if (!trailingQty.Groups["unit"].Success)
            return false;
        var unit = trailingQty.Groups["unit"].Value;
        return unit.Equals("pc", StringComparison.OrdinalIgnoreCase)
               || unit.Equals("pcs", StringComparison.OrdinalIgnoreCase)
               || unit.Equals("piece", StringComparison.OrdinalIgnoreCase)
               || unit.Equals("pieces", StringComparison.OrdinalIgnoreCase);
    }

    private static bool IsInsidePackMultiplier(string text, int numberIndex)
    {
        if (numberIndex <= 0)
            return false;
        var prefix = text[..numberIndex];
        return Regex.IsMatch(prefix, @"[x×\*]\s*$", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
    }

    internal static int FindHeaderIndex(IReadOnlyList<string> lines)
    {
        var bestScore = 0;
        var bestIndex = -1;
        for (var i = 0; i < Math.Min(lines.Count, 80); i++)
        {
            var score = ScoreHeader(lines[i]);
            if (score > bestScore)
            {
                bestScore = score;
                bestIndex = i;
            }
        }

        return bestScore >= 2 ? bestIndex : -1;
    }

    private static int ScoreHeader(string line)
    {
        var normalized = NormalizeHeader(line);
        if (normalized.Length < 6)
            return 0;

        var score = 0;
        if (DescriptionSynonyms.Any(s => normalized.Contains(s, StringComparison.Ordinal)))
            score++;
        if (QtySynonyms.Any(s => ContainsWord(normalized, s)))
            score++;
        if (UnitCostSynonyms.Any(s => normalized.Contains(s, StringComparison.Ordinal)))
            score++;
        if (AmountSynonyms.Any(s => ContainsWord(normalized, s)))
            score++;
        return score;
    }

    private static bool ContainsWord(string haystack, string word)
    {
        return Regex.IsMatch(haystack, $@"\b{Regex.Escape(word)}\b", RegexOptions.IgnoreCase);
    }

    private static string NormalizeHeader(string line)
        => Regex.Replace(line.ToLowerInvariant(), @"[^a-z0-9%]+", " ").Trim();

    private static bool LooksLikeHeader(string name)
    {
        var n = NormalizeHeader(name);
        return DescriptionSynonyms.Any(s => n == s)
               || QtySynonyms.Any(s => n == s)
               || n is "description qty" or "item code description";
    }

    private static bool LooksLikeTotalLabel(string name)
    {
        var n = NormalizeHeader(name);
        return n is "subtotal" or "total" or "gst" or "tax" or "freight" or "balance"
               or "amount due" or "total balance" or "total balance due"
               || n.StartsWith("total ", StringComparison.Ordinal)
               || n.StartsWith("subtotal ", StringComparison.Ordinal);
    }

    private static bool ShouldSkip(string line)
    {
        var lower = line.Trim().ToLowerInvariant();
        if (lower.Length == 0)
            return true;
        if (SkipPrefixes.Any(p => lower.StartsWith(p, StringComparison.Ordinal)))
            return true;
        if (ScoreHeader(line) >= 2)
            return true;
        if (!HasLetter(line))
            return true; // totals-only numeric lines
        return false;
    }

    private static int DetectUnitsPerCarton(string name, int qtyFallback)
    {
        var m = PackParenRegex.Match(name);
        if (m.Success && int.TryParse(m.Groups["n"].Value, out var n) && n > 0)
            return n;
        m = PackInlineRegex.Match(name);
        if (m.Success && int.TryParse(m.Groups["n"].Value, out n) && n > 0)
            return n;
        return qtyFallback > 0 ? qtyFallback : 1;
    }

    private static bool HasLetter(string value) => value.Any(char.IsLetter);

    private static string Truncate(string value, int max)
        => value.Length <= max ? value : value[..max] + "…";

    private static List<string> SplitLines(string fullText)
        => fullText.Replace("\r\n", "\n").Replace('\r', '\n')
            .Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .ToList();
}
