using System.Globalization;
using System.Text.RegularExpressions;
using Supermarket.Application.Inventory.Interfaces;

namespace Supermarket.Application.Inventory;

/// <summary>
/// Turns printed invoice quantity, price, amount, and pack size into sellable units and unit cost.
/// The line amount decides whether the printed quantity is already pieces or cartons.
/// </summary>
public static class InvoiceQuantityResolver
{
    private static readonly Regex ExplicitPackRegex = new(
        @"(?:[x×\*]\s*(?<pack>\d+)\s*(?:pcs?|pce|pieces?|pkts?|jars?|pk|packs?)\b)|(?:(?<pack>\d+)\s*(?:pcs?|pce|pieces?|pkts?|jars?|packs?)\b)|(?:(?<pack>\d+)\s*(?:/|per)\s*(?:box|ctn|carton|case|outer)\b)",
        RegexOptions.Compiled | RegexOptions.CultureInvariant | RegexOptions.IgnoreCase);

    private static readonly Regex BareMultiplierRegex = new(
        @"[x×\*]\s*(?<pack>\d+)\b",
        RegexOptions.Compiled | RegexOptions.CultureInvariant | RegexOptions.IgnoreCase);

    private static readonly Regex CartonTimesPackRegex = new(
        @"(?<cartons>\d+)\s*[x×\*]\s*(?<pack>\d+)\b",
        RegexOptions.Compiled | RegexOptions.CultureInvariant | RegexOptions.IgnoreCase);

    public sealed record Decision(
        bool Skip,
        int ReceivedUnits,
        decimal UnitCost,
        decimal LineTotal,
        int UnitsPerCarton,
        int Cartons,
        bool IsFree,
        bool NeedsReview,
        string Reason,
        decimal? PrintedQuantity);

    public static InvoiceParseRawResult Apply(InvoiceParseRawResult raw, string? ownerPrompt)
    {
        var lines = new List<InvoiceParseRawLine>();
        var warnings = raw.Warnings?.ToList() ?? [];
        var skippedCredits = 0;
        var skippedNotShipped = 0;
        var reviewCount = 0;

        foreach (var line in raw.Lines)
        {
            var decision = Resolve(line, ownerPrompt);
            if (decision.Skip)
            {
                if (decision.Reason == "Not shipped.")
                    skippedNotShipped++;
                else
                    skippedCredits++;
                continue;
            }

            if (decision.NeedsReview)
                reviewCount++;

            lines.Add(line with
            {
                UnitsPerCarton = decision.UnitsPerCarton,
                CartonsOrdered = decision.Cartons,
                CartonsReceived = decision.Cartons,
                ReceivedUnits = decision.ReceivedUnits,
                CartonPrice = decision.UnitsPerCarton > 1
                    ? Math.Round(decision.UnitCost * decision.UnitsPerCarton, 4, MidpointRounding.AwayFromZero)
                    : decision.UnitCost,
                UnitCost = decision.UnitCost,
                LineTotal = decision.LineTotal,
                IsFree = decision.IsFree,
                PrintedQuantity = decision.PrintedQuantity,
                QuantityReason = decision.Reason,
                NeedsReview = decision.NeedsReview
            });
        }

        if (skippedCredits > 0)
            warnings.Add($"{skippedCredits} credit or return line{(skippedCredits == 1 ? "" : "s")} skipped.");
        if (skippedNotShipped > 0)
            warnings.Add($"{skippedNotShipped} line{(skippedNotShipped == 1 ? "" : "s")} not shipped and skipped.");
        if (reviewCount > 0)
            warnings.Add($"{reviewCount} line{(reviewCount == 1 ? "" : "s")} need qty and cost checked before saving.");

        return raw with { Lines = lines, Warnings = warnings };
    }

    public static Decision Resolve(InvoiceParseRawLine line, string? ownerPrompt)
    {
        var name = string.IsNullOrWhiteSpace(line.RawName) ? line.CleanedName : line.RawName;
        var printedQty = line.PrintedQuantity ?? (line.CartonsReceived > 0 ? line.CartonsReceived : line.ReceivedUnits);
        var printedPrice = line.PrintedUnitPrice ?? line.UnitCost;
        var printedAmount = line.PrintedLineTotal ?? line.LineTotal;
        var ownerCartons = OwnerSaysQtyIsCartons(ownerPrompt);
        var cartonUom = InvoiceDescriptionPack.IsCartonUom(line.UnitType) || IsCartonWord(line.UnitType);
        var weightUom = IsWeightUom(line.UnitType);

        if (printedQty < 0 || printedAmount < 0 || printedPrice < 0)
        {
            return new Decision(true, 0, 0, 0, 1, 0, false, false, "Credit or return line skipped.", printedQty);
        }

        if (line.ShippedQuantity is 0)
        {
            return new Decision(true, 0, 0, 0, 1, 0, false, false, "Not shipped.", printedQty);
        }

        var pack = ResolvePack(name, line.UnitsPerCarton, line.PackPrinted, printedQty);
        var qtyWhole = IsWhole(printedQty);
        var qty = qtyWhole ? (int)decimal.Round(printedQty, 0, MidpointRounding.AwayFromZero) : 0;

        if (weightUom && !qtyWhole)
        {
            var rounded = Math.Max(1, (int)decimal.Round(printedQty, 0, MidpointRounding.AwayFromZero));
            var cost = printedPrice > 0 ? printedPrice : (printedAmount > 0 ? decimal.Round(printedAmount / printedQty, 4) : 0);
            return Review(rounded, cost, printedAmount, 1, rounded, printedQty,
                $"Weight qty {printedQty.ToString(CultureInfo.InvariantCulture)} needs checking before saving.");
        }

        if (!qtyWhole || qty <= 0)
        {
            var fallback = Math.Max(line.ReceivedUnits, 0);
            return Review(fallback, line.UnitCost, line.LineTotal, Math.Max(1, line.UnitsPerCarton), Math.Max(1, line.CartonsReceived), printedQty,
                "Printed quantity could not be read as a whole number.");
        }

        var printedUnits = WholeOrNull(line.PrintedUnits);
        var free = printedAmount <= 0 && (line.IsFree || printedPrice <= 0 || printedAmount == 0);
        if (free)
        {
            var freeUnits = printedUnits
                ?? (pack > 1 && (ownerCartons || cartonUom || qty < pack) ? checked(qty * pack) : qty);
            return new Decision(false, freeUnits, 0, 0, Math.Max(1, pack), qty, true, false,
                freeUnits == qty ? "Free line, quantity kept." : $"Free line, quantity {freeUnits}.",
                printedQty);
        }

        if (printedUnits is int unitsFromColumn && unitsFromColumn > 0)
        {
            var columnCost = printedAmount > 0
                ? decimal.Round(printedAmount / unitsFromColumn, 4, MidpointRounding.AwayFromZero)
                : printedPrice;
            var listFits = printedPrice > 0 && (
                Fits(unitsFromColumn * printedPrice, printedAmount, printedPrice, printedAmount)
                || (pack > 1 && qty > 0 && Fits(qty * printedPrice, printedAmount, printedPrice, printedAmount)));
            var discounted = printedPrice > 0 && printedAmount > 0 && unitsFromColumn * printedPrice > printedAmount + 0.05m;
            if (listFits || discounted || printedPrice <= 0)
            {
                return new Decision(false, unitsFromColumn, columnCost, printedAmount, Math.Max(1, pack), Math.Max(qty, 1), false, false,
                    discounted
                        ? $"{unitsFromColumn} units kept, cost taken from the discounted amount."
                        : $"{unitsFromColumn} units kept from the Units column.",
                    printedQty);
            }
        }

        var pieceFits = Fits(qty * printedPrice, printedAmount, printedPrice, printedAmount);
        var expandedFits = pack > 1 && Fits(qty * pack * printedPrice, printedAmount, printedPrice, printedAmount);
        var amountFromAiQty = line.ReceivedUnits > 0 && line.UnitCost > 0 && Fits(line.ReceivedUnits * line.UnitCost, printedAmount, line.UnitCost, printedAmount);

        if (printedPrice <= 0 && printedAmount > 0)
        {
            var units = ownerCartons && pack > 1 ? checked(qty * pack) : qty;
            var derived = decimal.Round(printedAmount / units, 4, MidpointRounding.AwayFromZero);
            return new Decision(false, units, derived, printedAmount, Math.Max(1, pack), qty, false, units != qty && pack <= 1,
                units == qty ? "Unit cost taken from the line amount." : $"{qty} × {pack} = {units}, cost from the line amount.",
                printedQty);
        }

        // Owner rule: printed qty is cartons. Expand when the pack size is known.
        if (ownerCartons && pack > 1)
        {
            var units = checked(qty * pack);
            var unitCost = UnitCostFor(units, printedPrice, printedAmount, pack, piecePrice: expandedFits || !pieceFits);
            return new Decision(false, units, unitCost, printedAmount > 0 ? printedAmount : unitCost * units, pack, qty, false, false,
                $"{qty} cartons × {pack} = {units}.", printedQty);
        }

        if (ownerCartons && pack <= 1)
        {
            return Review(qty, printedPrice, printedAmount, 1, qty, printedQty,
                "Supplier rules say quantity is cartons, but pack size was not found.");
        }

        // Printed qty × pack × piece price equals the amount, and printed qty × price does not.
        if (expandedFits && !pieceFits)
        {
            var units = checked(qty * pack);
            return new Decision(false, units, printedPrice, printedAmount, pack, qty, false, false,
                $"{qty} × {pack} = {units}, piece price kept.", printedQty);
        }

        // Printed qty × price equals the amount. Keep pieces unless the price is a carton price.
        if (pieceFits)
        {
            if (pack > 1 && ShouldTreatAsCartonPrice(qty, pack, printedPrice, printedAmount, cartonUom, name, line.PackPrinted))
            {
                var units = checked(qty * pack);
                var unitCost = printedPrice > 0
                    ? decimal.Round(printedPrice / pack, 4, MidpointRounding.AwayFromZero)
                    : decimal.Round(printedAmount / units, 4, MidpointRounding.AwayFromZero);
                if (printedAmount > 0 && Fits(printedPrice * units, printedAmount, printedPrice, printedAmount))
                    unitCost = printedPrice;
                return new Decision(false, units, unitCost, printedAmount, pack, qty, false, false,
                    $"{qty} × {pack} = {units}, carton price split to unit cost.", printedQty);
            }

            return new Decision(false, qty, printedPrice, printedAmount, Math.Max(1, pack), pack > 1 ? Math.Max(1, qty / pack) : qty, false, false,
                "Printed quantity kept, amount matches.", printedQty);
        }

        // A line discount makes amount smaller than quantity × list price. Keep the units and use the paid amount.
        if (TryDiscountedUnits(qty, pack, printedPrice, printedAmount, line, name, out var discountedUnits))
        {
            var discountedCost = decimal.Round(printedAmount / discountedUnits, 4, MidpointRounding.AwayFromZero);
            return new Decision(false, discountedUnits, discountedCost, printedAmount, Math.Max(1, pack), qty, false, false,
                $"{discountedUnits} units kept, cost taken from the discounted amount.", printedQty);
        }

        // AI quantity already fits the amount, and printed qty was missing or already that quantity.
        if (amountFromAiQty && (line.PrintedQuantity is null || line.ReceivedUnits == qty))
        {
            return new Decision(false, line.ReceivedUnits, line.UnitCost, printedAmount, Math.Max(1, line.UnitsPerCarton), Math.Max(1, line.CartonsReceived), false, false,
                "Quantity kept, amount matches.", printedQty);
        }

        // Printed fields missing or AI changed them: recover a whole quantity from amount ÷ price.
        if (printedPrice > 0 && printedAmount > 0)
        {
            var recovered = printedAmount / printedPrice;
            if (IsWhole(recovered) && recovered > 0)
            {
                var recoveredQty = (int)decimal.Round(recovered, 0, MidpointRounding.AwayFromZero);
                if (recoveredQty != qty)
                {
                    return new Decision(false, recoveredQty, printedPrice, printedAmount, Math.Max(1, pack), recoveredQty, false, false,
                        $"Quantity corrected to {recoveredQty} so quantity × cost matches the line amount.", printedQty);
                }
            }
        }

        var reviewCost = printedPrice > 0 ? printedPrice : line.UnitCost;
        var reviewAmount = printedAmount > 0 ? printedAmount : line.LineTotal;
        return Review(qty, reviewCost, reviewAmount, Math.Max(1, pack), qty, printedQty,
            "Quantity, price, and amount do not agree. Check this line before saving.");
    }

    private static Decision Review(
        int qty,
        decimal cost,
        decimal amount,
        int pack,
        int cartons,
        decimal? printedQty,
        string reason)
        => new(false, Math.Max(qty, 0), cost, amount, Math.Max(1, pack), Math.Max(cartons, 0), false, true, reason, printedQty);

    private static bool ShouldTreatAsCartonPrice(
        int qty,
        int pack,
        decimal price,
        decimal amount,
        bool cartonUom,
        string? name,
        bool packPrinted)
    {
        if (LooksPiecePriced(qty, pack, price, amount))
            return false;

        if (cartonUom || qty < pack)
            return true;

        // Multi-carton carton price: qty × price = amount, but one carton is not the whole line.
        if (qty >= pack && price > 0 && amount > 0 && !Fits(price * pack, amount, price, amount))
            return packPrinted || HasExplicitPack(name) || CountBareMultipliers(name) > 0;

        return false;
    }

    private static bool LooksPiecePriced(int qty, int pack, decimal price, decimal amount)
    {
        if (pack <= 1 || qty < pack || price <= 0 || amount <= 0 || qty % pack != 0)
            return false;

        var packs = qty / pack;
        return Fits(price * qty, amount, price, amount)
               && Fits(price * pack, amount / packs, price, amount);
    }

    private static int ResolvePack(string? name, int unitsPerCarton, bool packPrinted, decimal printedQty)
    {
        if (packPrinted && unitsPerCarton > 1)
            return unitsPerCarton;

        if (TryCartonTimesPack(name, printedQty, out var timesPack))
            return timesPack;

        var explicitPacks = ExplicitPacks(name);
        var bare = BareMultipliers(name);
        if (explicitPacks.Count >= 2)
            return explicitPacks[^1];
        if (explicitPacks.Count == 1 && bare.Count >= 2)
            return bare[^1];
        if (explicitPacks.Count == 1)
            return explicitPacks[0];
        if (bare.Count >= 2)
            return bare[^1];
        if (bare.Count == 1)
            return bare[0];
        if (unitsPerCarton > 1)
            return unitsPerCarton;
        return 1;
    }

    private static bool TryCartonTimesPack(string? name, decimal printedQty, out int pack)
    {
        pack = 0;
        if (string.IsNullOrWhiteSpace(name) || !IsWhole(printedQty))
            return false;

        var qty = (int)decimal.Round(printedQty, 0, MidpointRounding.AwayFromZero);
        foreach (Match match in CartonTimesPackRegex.Matches(name))
        {
            if (!int.TryParse(match.Groups["cartons"].Value, NumberStyles.Integer, CultureInfo.InvariantCulture, out var cartons)
                || !int.TryParse(match.Groups["pack"].Value, NumberStyles.Integer, CultureInfo.InvariantCulture, out var found)
                || found <= 1)
                continue;

            if (cartons == qty)
            {
                pack = found;
                return true;
            }
        }

        return false;
    }

    private static List<int> ExplicitPacks(string? name)
    {
        var packs = new List<int>();
        if (string.IsNullOrWhiteSpace(name))
            return packs;

        foreach (Match match in ExplicitPackRegex.Matches(name))
        {
            if (int.TryParse(match.Groups["pack"].Value, NumberStyles.Integer, CultureInfo.InvariantCulture, out var pack) && pack > 1)
                packs.Add(pack);
        }

        return packs;
    }

    private static List<int> BareMultipliers(string? name)
    {
        var packs = new List<int>();
        if (string.IsNullOrWhiteSpace(name))
            return packs;

        foreach (Match match in BareMultiplierRegex.Matches(name))
        {
            if (int.TryParse(match.Groups["pack"].Value, NumberStyles.Integer, CultureInfo.InvariantCulture, out var pack) && pack > 1)
                packs.Add(pack);
        }

        return packs;
    }

    private static bool HasExplicitPack(string? name) => ExplicitPacks(name).Count > 0;

    private static int CountBareMultipliers(string? name) => BareMultipliers(name).Count;

    private static decimal UnitCostFor(int units, decimal printedPrice, decimal printedAmount, int pack, bool piecePrice)
    {
        if (printedAmount > 0 && units > 0 && (!piecePrice || printedPrice <= 0))
            return decimal.Round(printedAmount / units, 4, MidpointRounding.AwayFromZero);
        if (piecePrice && printedPrice > 0)
            return printedPrice;
        if (printedPrice > 0 && pack > 1)
            return decimal.Round(printedPrice / pack, 4, MidpointRounding.AwayFromZero);
        return printedPrice;
    }

    public static bool OwnerSaysQtyIsCartons(string? ownerPrompt)
    {
        if (string.IsNullOrWhiteSpace(ownerPrompt))
            return false;

        var text = ownerPrompt.ToLowerInvariant();
        return text.Contains("qty is carton", StringComparison.Ordinal)
               || text.Contains("qty is cartons", StringComparison.Ordinal)
               || text.Contains("quantity is carton", StringComparison.Ordinal)
               || text.Contains("quantity is cartons", StringComparison.Ordinal)
               || text.Contains("qty column is carton", StringComparison.Ordinal)
               || text.Contains("quantity column is carton", StringComparison.Ordinal)
               || text.Contains("qty is box", StringComparison.Ordinal)
               || text.Contains("qty is boxes", StringComparison.Ordinal)
               || text.Contains("quantity is box", StringComparison.Ordinal)
               || text.Contains("quantity is boxes", StringComparison.Ordinal)
               || text.Contains("qty = carton", StringComparison.Ordinal)
               || text.Contains("qty=carton", StringComparison.Ordinal);
    }

    private static bool IsCartonWord(string? unitType)
    {
        if (string.IsNullOrWhiteSpace(unitType))
            return false;
        var unit = unitType.Trim().ToUpperInvariant();
        return unit is "CTN" or "BOX" or "CASE" or "OUTER";
    }

    private static bool IsWeightUom(string? unitType)
    {
        if (string.IsNullOrWhiteSpace(unitType))
            return false;
        var unit = unitType.Trim().ToLowerInvariant();
        return unit is "kg" or "kgs" or "kilogram" or "kilograms" or "g" or "gm";
    }

    private static bool Fits(decimal left, decimal right, decimal price, decimal amount)
    {
        if (price <= 0 || amount <= 0)
            return false;
        var tolerance = Math.Max(0.05m, Math.Abs(amount) * 0.01m);
        return Math.Abs(left - right) <= tolerance;
    }

    private static bool IsPlausibleDiscount(decimal listTotal, decimal paidAmount)
    {
        if (listTotal <= paidAmount + 0.05m || paidAmount <= 0)
            return false;
        var paidShare = paidAmount / listTotal;
        return paidShare >= 0.05m && paidShare < 1m;
    }

    private static bool IsWhole(decimal value)
        => Math.Abs(value - decimal.Round(value, 0, MidpointRounding.AwayFromZero)) <= 0.001m;

    private static int? WholeOrNull(decimal? value)
    {
        if (value is null || !IsWhole(value.Value) || value.Value <= 0)
            return null;
        return (int)decimal.Round(value.Value, 0, MidpointRounding.AwayFromZero);
    }

    private static bool TryDiscountedUnits(
        int qty,
        int pack,
        decimal printedPrice,
        decimal printedAmount,
        InvoiceParseRawLine line,
        string? name,
        out int units)
    {
        units = 0;
        if (printedPrice <= 0 || printedAmount <= 0)
            return false;

        var packEvidence = line.PackPrinted || HasExplicitPack(name) || CountBareMultipliers(name) > 0 || line.UnitsPerCarton > 1;
        var expanded = pack > 1 && packEvidence ? checked(qty * pack) : 0;
        var qtyLooksLikeCartons = pack > 1 && qty < pack;

        // Carton count with a unit or carton price: expand first, then apply the discount to cost.
        if (expanded > 0 && qtyLooksLikeCartons)
        {
            var expandedList = expanded * printedPrice;
            if (line.CartonPrice > 0)
                expandedList = Math.Max(expandedList, qty * line.CartonPrice);
            if (IsPlausibleDiscount(expandedList, printedAmount) || IsPlausibleDiscount(qty * printedPrice, printedAmount))
            {
                units = expanded;
                return true;
            }
        }

        // Printed quantity is already sellable units, and the amount is the price after discount.
        if (IsPlausibleDiscount(qty * printedPrice, printedAmount))
        {
            units = qty;
            return true;
        }

        return false;
    }
}
