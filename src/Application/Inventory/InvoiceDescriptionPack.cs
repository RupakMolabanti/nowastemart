using System.Globalization;
using System.Text.RegularExpressions;

namespace Supermarket.Application.Inventory;

/// <summary>
/// Detects pack sizes embedded in product descriptions (e.g. "x 20pc", "*20pc")
/// and expands carton qty columns into sellable units.
/// </summary>
public static class InvoiceDescriptionPack
{
    /// <summary>Pack count written as a multiplier in the name: x20pc, x 20 pc, *12, ×24pcs.</summary>
    private static readonly Regex MultiplierPackRegex = new(
        @"[x×\*]\s*(?<pack>\d+)\s*(?:pcs?|pieces?)?\b",
        RegexOptions.Compiled | RegexOptions.CultureInvariant | RegexOptions.IgnoreCase);

    private static readonly HashSet<string> CartonUoms = new(StringComparer.OrdinalIgnoreCase)
    {
        "BOX", "BOXES", "CTN", "CTNS", "CARTON", "CARTONS", "CASE", "CASES", "OUTER", "OUTERS"
    };

    public static bool TryGetMultiplierPack(string? description, out int pack)
    {
        pack = 0;
        if (string.IsNullOrWhiteSpace(description))
            return false;

        var m = MultiplierPackRegex.Match(description);
        if (!m.Success
            || !int.TryParse(m.Groups["pack"].Value, NumberStyles.Integer, CultureInfo.InvariantCulture, out var n)
            || n <= 1)
            return false;

        pack = n;
        return true;
    }

    public static bool IsCartonUom(string? unitType)
        => !string.IsNullOrWhiteSpace(unitType) && CartonUoms.Contains(unitType.Trim());

    /// <summary>
    /// When the description has an xNpc-style pack and qty is cartons, expand to units
    /// and derive per-unit cost from the carton/list price.
    /// Returns false when qty already looks like piece count (unit-priced).
    /// </summary>
    public static bool TryExpandCartonQty(
        string? description,
        int qty,
        decimal listedPrice,
        decimal lineTotal,
        string? unitType,
        out int cartons,
        out int unitsPerCarton,
        out int receivedUnits,
        out decimal cartonPrice,
        out decimal unitCost)
    {
        cartons = Math.Max(qty, 0);
        unitsPerCarton = 1;
        receivedUnits = Math.Max(qty, 0);
        cartonPrice = listedPrice;
        unitCost = listedPrice;

        if (qty <= 0 || !TryGetMultiplierPack(description, out var pack))
            return false;

        var isCartonUom = IsCartonUom(unitType);
        var priceFitsQty = listedPrice <= 0m
                           || lineTotal <= 0m
                           || ApproximatelyEqual(listedPrice * qty, lineTotal);

        // Piece-priced line: qty is units, listed is unit cost (e.g. 20 × $2.80 = $56 with "x 20pc").
        var looksPiecePriced = !isCartonUom
                               && qty >= pack
                               && listedPrice > 0m
                               && lineTotal > 0m
                               && ApproximatelyEqual(listedPrice * qty, lineTotal)
                               && ApproximatelyEqual(listedPrice * pack, lineTotal / Math.Max(1, qty / pack));

        if (looksPiecePriced)
        {
            unitsPerCarton = pack;
            receivedUnits = qty;
            cartons = Math.Max(1, qty / pack);
            cartonPrice = Math.Round(listedPrice * pack, 4, MidpointRounding.AwayFromZero);
            unitCost = listedPrice;
            return false;
        }

        // Expand when: carton UoM, qty smaller than pack, or carton-priced multi-box
        // (listed × qty ≈ total but listed × pack is not ≈ total for a single-carton unit line).
        var looksCartonPricedMulti = !isCartonUom
                                     && qty >= pack
                                     && priceFitsQty
                                     && listedPrice > 0m
                                     && lineTotal > 0m
                                     && ApproximatelyEqual(listedPrice * qty, lineTotal)
                                     && !ApproximatelyEqual(listedPrice * pack, lineTotal);

        if (!(isCartonUom || qty < pack || looksCartonPricedMulti))
            return false;

        cartons = qty;
        unitsPerCarton = pack;
        receivedUnits = checked(qty * pack);
        cartonPrice = listedPrice > 0m
            ? listedPrice
            : Math.Round(lineTotal / qty, 4, MidpointRounding.AwayFromZero);
        unitCost = Math.Round(cartonPrice / pack, 4, MidpointRounding.AwayFromZero);

        // Listed was already the per-unit price while qty was cartons.
        if (listedPrice > 0m && ApproximatelyEqual(listedPrice * receivedUnits, lineTotal))
        {
            unitCost = listedPrice;
            cartonPrice = Math.Round(listedPrice * pack, 4, MidpointRounding.AwayFromZero);
        }

        return true;
    }

    private static bool ApproximatelyEqual(decimal a, decimal b)
        => Math.Abs(a - b) <= 0.05m;
}