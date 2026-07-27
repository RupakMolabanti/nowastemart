using Supermarket.Application.Inventory;
using Supermarket.Infrastructure.Inventory.Invoices;

namespace Supermarket.Tests;

public sealed class InvoiceDescriptionPackTests
{
    [Theory]
    [InlineData("Pipe Masala 140g x 20pc", 20)]
    [InlineData("Party Mix 150g *20pc", 20)]
    [InlineData("Snack ×12pcs", 12)]
    [InlineData("No pack hint here", null)]
    public void TryGetMultiplierPack_ReadsCommonHints(string name, int? expected)
    {
        var ok = InvoiceDescriptionPack.TryGetMultiplierPack(name, out var pack);
        if (expected is null)
        {
            Assert.False(ok);
            return;
        }

        Assert.True(ok);
        Assert.Equal(expected, pack);
    }

    [Fact]
    public void TryExpandCartonQty_ExpandsAahaStyleCartonPrice()
    {
        var expanded = InvoiceDescriptionPack.TryExpandCartonQty(
            "Pipe Masala 140g x 20pc",
            qty: 1,
            listedPrice: 56.00m,
            lineTotal: 56.00m,
            unitType: "BOX",
            out var cartons,
            out var pack,
            out var received,
            out var cartonPrice,
            out var unitCost);

        Assert.True(expanded);
        Assert.Equal(1, cartons);
        Assert.Equal(20, pack);
        Assert.Equal(20, received);
        Assert.Equal(56.00m, cartonPrice);
        Assert.Equal(2.80m, unitCost);
    }

    [Fact]
    public void TryExpandCartonQty_DoesNotExpandWhenAlreadyUnitPriced()
    {
        var expanded = InvoiceDescriptionPack.TryExpandCartonQty(
            "Pipe Masala 140g x 20pc",
            qty: 20,
            listedPrice: 2.80m,
            lineTotal: 56.00m,
            unitType: null,
            out _,
            out var pack,
            out var received,
            out _,
            out var unitCost);

        Assert.False(expanded);
        Assert.Equal(20, pack);
        Assert.Equal(20, received);
        Assert.Equal(2.80m, unitCost);
    }

    [Fact]
    public void GenericParser_ExpandsPackFromDescription()
    {
        const string text = """
            Random Wholesale Pty Ltd
            Invoice No: RW-100
            Item ID Description UoM Qty Unit price Amount
            ATS09 Pipe Masala 140g x 20pc Box 1 56.00 56.00
            XYZ1 Curry Powder 50g *10pc Box 3 30.00 90.00
            """;

        var result = new GenericInvoiceParser().Parse(text);
        Assert.Equal(2, result.Lines.Count);

        Assert.Equal(20, result.Lines[0].ReceivedUnits);
        Assert.Equal(20, result.Lines[0].UnitsPerCarton);
        Assert.Equal(2.80m, result.Lines[0].UnitCost);
        Assert.Equal(56.00m, result.Lines[0].CartonPrice);

        Assert.Equal(30, result.Lines[1].ReceivedUnits);
        Assert.Equal(10, result.Lines[1].UnitsPerCarton);
        Assert.Equal(3.00m, result.Lines[1].UnitCost);
    }

    [Fact]
    public void LayoutMapper_ExpandsPackFromDescription()
    {
        var cells = new IReadOnlyList<string>[]
        {
            new[] { "Description", "Qty", "Unit price", "Amount" },
            new[] { "Pipe Masala 140g x 20pc", "1", "56.00", "56.00" },
            new[] { "Snack Mix 100g *12pc", "2", "24.00", "48.00" },
        };

        var lines = InvoiceLayoutColumnMapper.Apply(cells, 0, 0, 1, 2, 3);
        Assert.Equal(2, lines.Count);
        Assert.Equal(20, lines[0].ReceivedUnits);
        Assert.Equal(2.80m, lines[0].UnitCost);
        Assert.Equal(24, lines[1].ReceivedUnits);
        Assert.Equal(2.00m, lines[1].UnitCost);
    }
}