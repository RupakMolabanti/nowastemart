using System.Globalization;
using System.Text.RegularExpressions;
using Supermarket.Application.Inventory.Interfaces;
using Supermarket.Application.Inventory.Models;

namespace Supermarket.Application.Inventory;

/// <summary>
/// Maps an OCR layout table + owner column labels into invoice line rows.
/// </summary>
public static class InvoiceLayoutColumnMapper
{
    public const string RoleIgnore = "ignore";
    public const string RoleName = "name";
    public const string RoleQty = "qty";
    public const string RoleUnitCost = "unitCost";
    public const string RoleLineTotal = "lineTotal";
    public const string RoleTax = "tax";
    public const string RoleTaxAmount = "taxAmount";
    public const string RoleExpiry = "expiry";

    public static InvoiceLayoutColumnGuess? GuessMapping(IReadOnlyList<IReadOnlyList<string>> cells)
    {
        if (cells.Count == 0)
            return null;

        var colCount = cells.Max(r => r.Count);
        if (colCount == 0)
            return null;

        var bestHeader = 0;
        var bestScore = -1;
        for (var r = 0; r < Math.Min(cells.Count, 8); r++)
        {
            var score = ScoreHeaderRow(PadRow(cells[r], colCount));
            if (score > bestScore)
            {
                bestScore = score;
                bestHeader = r;
            }
        }

        if (bestScore < 1)
            return null;

        var header = PadRow(cells[bestHeader], colCount);
        var nameCol = FindCol(header, "description", "product", "item", "particulars", "goods", "name");
        var qtyCol = FindCol(header, "qty", "quantity", "units", "shipped", "received");
        var unitCostCol = FindCol(header, "rate", "unit price", "unit cost", "price", "net price", "disc");
        var lineTotalCol = FindCol(header, "amount", "line total", "line amount", "extended", "total");
        var taxCol = FindTaxCol(header);
        var taxAmountCol = FindTaxAmountCol(header);
        var expiryCol = FindCol(header, "expiry", "bbd", "best before", "best-before", "use by", "use-by", "exp");

        if (nameCol < 0 || qtyCol < 0)
            return null;

        return new InvoiceLayoutColumnGuess(
            TableIndex: 0,
            HeaderRowIndex: bestHeader,
            NameCol: nameCol,
            QtyCol: qtyCol,
            UnitCostCol: unitCostCol >= 0 ? unitCostCol : null,
            LineTotalCol: lineTotalCol >= 0 ? lineTotalCol : null,
            TaxCol: taxCol >= 0 ? taxCol : null,
            TaxAmountCol: taxAmountCol >= 0 ? taxAmountCol : null,
            ExpiryCol: expiryCol >= 0 ? expiryCol : null);
    }

    public static IReadOnlyList<InvoiceParseRawLine> Apply(
        IReadOnlyList<IReadOnlyList<string>> cells,
        int headerRowIndex,
        int nameCol,
        int qtyCol,
        int? unitCostCol,
        int? lineTotalCol,
        int? taxCol = null,
        int? taxAmountCol = null,
        int? expiryCol = null)
    {
        if (cells.Count == 0)
            return Array.Empty<InvoiceParseRawLine>();

        var colCount = cells.Max(r => r.Count);
        if (nameCol < 0 || qtyCol < 0 || nameCol >= colCount || qtyCol >= colCount)
            throw new InvalidOperationException("Name and quantity columns are required and must be valid indexes.");

        if (unitCostCol is null && lineTotalCol is null)
            throw new InvalidOperationException("Map at least one of unit cost or line total.");

        var lines = new List<InvoiceParseRawLine>();
        for (var r = 0; r < cells.Count; r++)
        {
            if (r == headerRowIndex)
                continue;

            var row = PadRow(cells[r], colCount);
            var name = row[nameCol].Trim();
            if (name.Length < 2 || LooksLikeNoise(name))
                continue;

            if (!TryParseInt(row[qtyCol], out var qty) || qty <= 0)
                continue;

            decimal lineTotal = 0m;
            decimal unitCost = 0m;
            var hasTotal = lineTotalCol is int tc && tc >= 0 && tc < colCount && TryParseMoney(row[tc], out lineTotal);
            var hasUnit = unitCostCol is int uc && uc >= 0 && uc < colCount && TryParseMoney(row[uc], out unitCost);

            if (!hasTotal && !hasUnit)
                continue;

            if (!hasUnit && hasTotal && qty > 0)
                unitCost = Math.Round(lineTotal / qty, 4, MidpointRounding.AwayFromZero);
            if (!hasTotal && hasUnit)
                lineTotal = Math.Round(unitCost * qty, 2, MidpointRounding.AwayFromZero);

            string? taxType = null;
            if (taxCol is int taxIdx && taxIdx >= 0 && taxIdx < colCount)
                taxType = NormalizeTaxType(row[taxIdx]);

            decimal? taxAmount = null;
            if (taxAmountCol is int taIdx && taIdx >= 0 && taIdx < colCount
                && TryParseMoney(row[taIdx], out var parsedTax) && parsedTax >= 0m)
            {
                taxAmount = parsedTax;
            }

            DateOnly? expiry = null;
            if (expiryCol is int expIdx && expIdx >= 0 && expIdx < colCount)
                expiry = TryParseExpiry(row[expIdx]);

            var isFree = lineTotal == 0m && unitCost == 0m;
            var cartons = qty;
            var unitsPerCarton = 1;
            var receivedUnits = qty;
            var cartonPrice = unitCost;
            var finalUnitCost = isFree ? 0m : unitCost;

            if (!isFree
                && InvoiceDescriptionPack.TryExpandCartonQty(
                    name, qty, unitCost, lineTotal, unitType: null,
                    out cartons, out unitsPerCarton, out receivedUnits, out cartonPrice, out finalUnitCost))
            {
                // Expanded from description pack (x20pc / *20pc).
            }
            else if (InvoiceDescriptionPack.TryGetMultiplierPack(name, out var packHint) && packHint > 1)
            {
                unitsPerCarton = packHint;
            }

            lines.Add(new InvoiceParseRawLine(
                RawName: name,
                CleanedName: name,
                SupplierCode: null,
                UnitType: null,
                UnitsPerCarton: unitsPerCarton,
                CartonsOrdered: cartons,
                CartonsReceived: cartons,
                ReceivedUnits: receivedUnits,
                CartonPrice: cartonPrice,
                UnitCost: isFree ? 0m : finalUnitCost,
                LineTotal: lineTotal,
                IsFree: isFree,
                TaxType: taxType,
                TaxAmount: taxAmount,
                ExpiryDate: expiry));
        }

        return lines;
    }

    /// <summary>Maps invoice GST labels to restock tax values ("Gst" / "GstFree").</summary>
    public static string? NormalizeTaxType(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw))
            return null;

        var n = Normalize(raw);
        if (n.Length == 0)
            return null;

        if (n is "gst free" or "gstfree" or "tax free" or "taxfree" or "exempt" or "free" or "nil" or "n a" or "na")
            return "GstFree";

        if (n.Contains("free", StringComparison.Ordinal) || n.Contains("exempt", StringComparison.Ordinal))
            return "GstFree";

        if (n is "gst" or "tax" or "taxable" or "10" or "10%" or "gst 10" or "gst10")
            return "Gst";

        if (n.Contains("gst", StringComparison.Ordinal) || n.Contains("tax", StringComparison.Ordinal))
            return "Gst";

        return null;
    }

    private static int ScoreHeaderRow(IReadOnlyList<string> row)
    {
        var score = 0;
        foreach (var cell in row)
        {
            var n = Normalize(cell);
            if (ContainsAny(n, "description", "product", "item", "particulars", "goods", "name"))
                score++;
            if (ContainsAny(n, "qty", "quantity", "units"))
                score++;
            if (ContainsAny(n, "rate", "unit price", "unit cost", "price"))
                score++;
            if (ContainsAny(n, "amount", "line total", "total", "extended"))
                score++;
            if (IsTaxHeader(n))
                score++;
            if (IsTaxAmountHeader(n))
                score++;
            if (ContainsAny(n, "expiry", "bbd", "best before", "use by", "exp"))
                score++;
        }

        return score;
    }

    private static int FindCol(IReadOnlyList<string> header, params string[] needles)
    {
        for (var c = 0; c < header.Count; c++)
        {
            var n = Normalize(header[c]);
            if (ContainsAny(n, needles))
                return c;
        }

        return -1;
    }

    private static int FindTaxCol(IReadOnlyList<string> header)
    {
        for (var c = 0; c < header.Count; c++)
        {
            if (IsTaxHeader(Normalize(header[c])))
                return c;
        }

        return -1;
    }

    private static int FindTaxAmountCol(IReadOnlyList<string> header)
    {
        for (var c = 0; c < header.Count; c++)
        {
            if (IsTaxAmountHeader(Normalize(header[c])))
                return c;
        }

        return -1;
    }

    private static bool IsTaxAmountHeader(string normalized)
    {
        if (normalized is "gst amount" or "tax amount" or "gst amt" or "tax amt" or "gst $" or "vat amount")
            return true;
        if (normalized.Contains("gst amount", StringComparison.Ordinal)
            || normalized.Contains("tax amount", StringComparison.Ordinal)
            || normalized.Contains("gst amt", StringComparison.Ordinal))
            return true;
        return false;
    }

    private static bool IsTaxHeader(string normalized)
    {
        if (IsTaxAmountHeader(normalized))
            return false;
        if (normalized is "gst" or "tax" or "tax type" or "gst status" or "tax code" or "taxable")
            return true;
        if (normalized.Contains("gst free", StringComparison.Ordinal))
            return true;
        // Avoid matching "gst amount" / "tax total" money columns.
        if (normalized.Contains("amount", StringComparison.Ordinal) || normalized.Contains("total", StringComparison.Ordinal))
            return false;
        return normalized is "gst" || (normalized.StartsWith("gst ", StringComparison.Ordinal) && normalized.Length <= 12);
    }

    private static bool ContainsAny(string haystack, params string[] needles)
        => needles.Any(n => haystack.Contains(n, StringComparison.Ordinal));

    private static string Normalize(string value)
        => Regex.Replace(value.ToLowerInvariant(), @"[^a-z0-9%]+", " ").Trim();

    private static List<string> PadRow(IReadOnlyList<string> row, int colCount)
    {
        var list = row.Select(c => c ?? "").ToList();
        while (list.Count < colCount)
            list.Add("");
        return list;
    }

    private static bool LooksLikeNoise(string name)
    {
        var n = Normalize(name);
        return n is "subtotal" or "total" or "gst" or "tax" or "freight" or "balance"
               || n.StartsWith("subtotal ", StringComparison.Ordinal)
               || n.StartsWith("total ", StringComparison.Ordinal)
               || n.StartsWith("page ", StringComparison.Ordinal);
    }

    private static bool TryParseInt(string raw, out int value)
    {
        value = 0;
        var cleaned = Regex.Replace(raw ?? "", @"[^\d\-]", "");
        return int.TryParse(cleaned, NumberStyles.Integer, CultureInfo.InvariantCulture, out value);
    }

    private static bool TryParseMoney(string raw, out decimal value)
    {
        value = 0m;
        if (string.IsNullOrWhiteSpace(raw))
            return false;
        var cleaned = raw.Replace("$", "", StringComparison.Ordinal)
            .Replace(",", "", StringComparison.Ordinal)
            .Replace("AUD", "", StringComparison.OrdinalIgnoreCase)
            .Trim();
        return decimal.TryParse(cleaned, NumberStyles.Number, CultureInfo.InvariantCulture, out value);
    }

    private static DateOnly? TryParseExpiry(string raw)
    {
        if (string.IsNullOrWhiteSpace(raw))
            return null;

        var cleaned = raw.Trim();
        string[] formats =
        [
            "d/M/yyyy", "dd/MM/yyyy", "d/MM/yyyy", "dd/M/yyyy",
            "yyyy-MM-dd", "d-M-yyyy", "dd-MM-yyyy",
            "d/M/yy", "dd/MM/yy",
        ];
        if (DateOnly.TryParseExact(cleaned, formats, CultureInfo.InvariantCulture, DateTimeStyles.None, out var exact))
            return exact;
        if (DateOnly.TryParse(cleaned, CultureInfo.InvariantCulture, DateTimeStyles.None, out var any))
            return any;
        return null;
    }
}
