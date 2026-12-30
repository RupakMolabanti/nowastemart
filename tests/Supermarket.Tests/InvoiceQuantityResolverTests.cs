using Supermarket.Application.Inventory;
using Supermarket.Application.Inventory.Interfaces;

namespace Supermarket.Tests;

public sealed class InvoiceQuantityResolverTests
{
    [Theory]
    [InlineData("Amul Ghee 1/2 ltr x 24 X 1", 24, 7.99, 191.76)]
    [InlineData("Amul ghee 1 lt x 12 X 3", 36, 14.50, 522.00)]
    [InlineData("Amul ghee 2 Lt x 6 X 1", 6, 29.00, 174.00)]
    [InlineData("AMUL COW GHEE 1LT X 12 X 2", 24, 14.99, 359.76)]
    [InlineData("AMUL PURE COW GHEE 5 LTR X 4 X 1", 20, 12.90, 258.00)]
    [InlineData("Lal Qilla Pure Basmati Rice POLY 5 KG X 4 X 5", 100, 3.90, 390.00)]
    [InlineData("LAL QILLA DIABETIC 5 KG X4 X 3", 60, 3.50, 210.00)]
    public void Keeps_printed_quantity_when_quantity_times_price_equals_amount(
        string name, int qty, decimal price, decimal amount)
    {
        var decision = InvoiceQuantityResolver.Resolve(Line(name, qty, price, amount, aiUnits: 4), null);

        Assert.False(decision.Skip);
        Assert.False(decision.NeedsReview);
        Assert.Equal(qty, decision.ReceivedUnits);
        Assert.Equal(price, decision.UnitCost);
    }

    [Fact]
    public void Expands_carton_quantity_when_pack_column_and_piece_price_fit_the_amount()
    {
        var line = Line("Rice pack", 3, 2.50m, 30.00m, aiUnits: 3) with
        {
            UnitsPerCarton = 4,
            PackPrinted = true
        };

        var decision = InvoiceQuantityResolver.Resolve(line, null);

        Assert.Equal(12, decision.ReceivedUnits);
        Assert.Equal(2.50m, decision.UnitCost);
        Assert.False(decision.NeedsReview);
    }

    [Fact]
    public void Expands_description_pack_when_quantity_is_cartons_and_price_is_carton_price()
    {
        var decision = InvoiceQuantityResolver.Resolve(
            Line("Pipe Masala 140g x 20pc", 1, 56.00m, 56.00m, aiUnits: 1),
            null);

        Assert.Equal(20, decision.ReceivedUnits);
        Assert.Equal(2.80m, decision.UnitCost);
    }

    [Fact]
    public void Keeps_piece_quantity_when_description_pack_is_already_priced_per_piece()
    {
        var decision = InvoiceQuantityResolver.Resolve(
            Line("Pipe Masala 140g x 20pc", 20, 2.80m, 56.00m, aiUnits: 20),
            null);

        Assert.Equal(20, decision.ReceivedUnits);
        Assert.Equal(2.80m, decision.UnitCost);
    }

    [Fact]
    public void Expands_when_owner_says_quantity_is_cartons()
    {
        var decision = InvoiceQuantityResolver.Resolve(
            Line("NANAK Kesar Rasmalai 850g X 10", 1, 147.50m, 147.50m, aiUnits: 1),
            "Qty column is cartons. Pack size is in the name.");

        Assert.Equal(10, decision.ReceivedUnits);
        Assert.Equal(14.75m, decision.UnitCost);
    }

    [Fact]
    public void Recovers_quantity_from_amount_when_ai_quantity_does_not_fit()
    {
        var line = Line("AMUL PURE COW GHEE 5 LTR X 4 X 1", 20, 12.90m, 258.00m, aiUnits: 4) with
        {
            PrintedQuantity = null,
            ReceivedUnits = 4,
            UnitCost = 12.90m,
            LineTotal = 258.00m,
            PrintedUnitPrice = 12.90m,
            PrintedLineTotal = 258.00m
        };

        var decision = InvoiceQuantityResolver.Resolve(line, null);

        Assert.Equal(20, decision.ReceivedUnits);
        Assert.Equal(12.90m, decision.UnitCost);
    }

    [Fact]
    public void Flags_a_line_when_quantity_price_and_amount_disagree()
    {
        var decision = InvoiceQuantityResolver.Resolve(
            Line("Unknown pack", 3, 4.00m, 19.00m, aiUnits: 3),
            null);

        Assert.True(decision.NeedsReview);
        Assert.Equal(3, decision.ReceivedUnits);
    }

    [Fact]
    public void Discounted_carton_line_keeps_units_and_uses_the_paid_amount()
    {
        var line = Line("WRAP PANEER TIKKA 24 Pce 1 ctn", 1, 4.20m, 84.67m, aiUnits: 1) with
        {
            UnitsPerCarton = 24,
            CartonPrice = 100.80m,
            PrintedUnits = 24
        };

        var decision = InvoiceQuantityResolver.Resolve(line, null);

        Assert.False(decision.NeedsReview);
        Assert.Equal(24, decision.ReceivedUnits);
        Assert.Equal(3.5279m, decision.UnitCost);
    }

    [Fact]
    public void Discounted_line_without_units_column_still_expands_the_pack()
    {
        var line = Line("WRAP MIX VEG 24 Pkt 1 ctn", 1, 4.20m, 84.67m, aiUnits: 1) with
        {
            UnitsPerCarton = 24,
            CartonPrice = 100.80m
        };

        var decision = InvoiceQuantityResolver.Resolve(line, null);

        Assert.False(decision.NeedsReview);
        Assert.Equal(24, decision.ReceivedUnits);
        Assert.Equal(3.5279m, decision.UnitCost);
    }

    [Fact]
    public void Free_carton_line_receives_the_pack_units()
    {
        var line = Line("SABUDANA TIKKI 12 PKT 320g", 1, 5.25m, 0m, aiUnits: 1) with
        {
            UnitsPerCarton = 12,
            IsFree = true,
            PrintedUnits = 12
        };

        var decision = InvoiceQuantityResolver.Resolve(line, null);

        Assert.True(decision.IsFree);
        Assert.Equal(12, decision.ReceivedUnits);
        Assert.Equal(0m, decision.UnitCost);
    }

    [Fact]
    public void Skips_lines_that_were_not_shipped()
    {
        var line = Line("Bhagwati Bajri Rotla", 1, 54.00m, 0m, aiUnits: 24) with
        {
            ShippedQuantity = 0,
            IsFree = true
        };

        var decision = InvoiceQuantityResolver.Resolve(line, null);

        Assert.True(decision.Skip);
    }

    [Fact]
    public void Positive_amount_is_not_treated_as_free()
    {
        var line = Line("Deep F B FPAmdBhakriPizza", 1, 127.60m, 127.60m, aiUnits: 8) with
        {
            IsFree = true,
            PrintedUnits = 8,
            ShippedQuantity = 1
        };

        var decision = InvoiceQuantityResolver.Resolve(line, null);

        Assert.False(decision.IsFree);
        Assert.Equal(8, decision.ReceivedUnits);
        Assert.Equal(15.95m, decision.UnitCost);
    }

    [Fact]
    public void Skips_credit_lines()
    {
        var decision = InvoiceQuantityResolver.Resolve(
            Line("Returned ghee", -2, 12.90m, -25.80m, aiUnits: 2),
            null);

        Assert.True(decision.Skip);
    }

    [Fact]
    public void Half_litre_does_not_match_one_kilo()
    {
        Assert.True(InvoiceNameCompatibility.SizesConflict("Amul Ghee 1/2 ltr", "Amul Ghee 1kg"));
        Assert.False(InvoiceNameCompatibility.SizesConflict("Amul ghee 1 lt", "Amul Ghee 1kg"));
        Assert.True(InvoiceNameCompatibility.DistinctiveWordsConflict(
            "LAL QILLA DIABETIC 5 KG",
            "Lal Qilla Basamati Rice 5kg"));
        Assert.False(InvoiceNameCompatibility.DistinctiveWordsConflict(
            "Lal Qilla Pure Basmati Rice POLY 5 KG",
            "Lal Qilla Basamati Rice 5kg"));
    }

    private static InvoiceParseRawLine Line(string name, decimal qty, decimal price, decimal amount, int aiUnits)
        => new(
            RawName: name,
            CleanedName: name,
            SupplierCode: null,
            UnitType: "EACH",
            UnitsPerCarton: 1,
            CartonsOrdered: (int)qty,
            CartonsReceived: (int)qty,
            ReceivedUnits: aiUnits,
            CartonPrice: price,
            UnitCost: price,
            LineTotal: amount,
            IsFree: false,
            PrintedQuantity: qty,
            PrintedUnitPrice: price,
            PrintedLineTotal: amount);
}
