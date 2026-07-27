using Supermarket.Infrastructure.Inventory.Invoices;

namespace Supermarket.Tests;

public sealed class AahaFoodInvoiceParserTests
{
    private const string SampleInvoice = """
        Aaha Food Wholesale
        Aaha Food Warehouse Pty Ltd
        3/10 Lawn Court, Craigieburn VIC 3064
        www.aahafood.com.au
        ABN: 55 168 352 038
        Tax invoice Invoice number Issue date Due date
        INV00000844 04/07/2026 18/07/2026
        Item ID Description UoM Qty
        including tax
        Unit price
        ($) Tax
        including tax
        Amount ($)
        ATS09 Pipe Masala 140g x 20pc Box 1 56.00 GST 56.00
        ATS13 Party Mix 150g x 20pc Box 1 56.00 GST 56.00
        ATS19 Hot & Spicy Wheels 150g x 20pc Box 1 56.00 GST 56.00
        ATS05 ChillI Chicken Tubes 150g x 20pc Box 1 56.00 GST 56.00
        ATS03 Tubes Chilli 150g x 20pc Box 1 56.00 GST 56.00
        Tax $25.45
        Total Amount $280.00
        """;

    [Fact]
    public void CanParse_DetectsAahaInvoice()
    {
        var parser = new AahaFoodInvoiceParser();
        Assert.True(parser.CanParse(SampleInvoice, null));
        Assert.True(parser.CanParse("unrelated", "Aaha Food Wholesale"));
    }

    [Fact]
    public void Parse_ExpandsPackFromDescriptionAndSplitsCartonPrice()
    {
        var parser = new AahaFoodInvoiceParser();
        var result = parser.Parse(SampleInvoice);

        Assert.Equal("INV00000844", result.InvoiceNumber);
        Assert.Equal("04/07/2026", result.InvoiceDate);
        Assert.Equal(5, result.Lines.Count);

        var first = result.Lines[0];
        Assert.Equal("ATS09", first.SupplierCode);
        Assert.Equal("Pipe Masala 140g x 20pc", first.CleanedName);
        Assert.Equal("BOX", first.UnitType);
        Assert.Equal(1, first.CartonsOrdered);
        Assert.Equal(1, first.CartonsReceived);
        Assert.Equal(20, first.UnitsPerCarton);
        Assert.Equal(20, first.ReceivedUnits);
        Assert.Equal(56.00m, first.CartonPrice);
        Assert.Equal(2.80m, first.UnitCost);
        Assert.Equal(56.00m, first.LineTotal);
        Assert.Equal("Gst", first.TaxType);
        Assert.False(first.IsFree);
    }

    [Theory]
    [InlineData("Snack Mix 100g x20pc", 20)]
    [InlineData("Snack Mix 100g x 20 pc", 20)]
    [InlineData("Snack Mix 100g *20pc", 20)]
    [InlineData("Snack Mix 100g * 12pcs", 12)]
    [InlineData("Snack Mix 100g ×24", 24)]
    [InlineData("Snack Mix 100g no pack", 1)]
    public void DetectPackSize_HandlesCommonHints(string name, int expected)
    {
        Assert.Equal(expected, AahaFoodInvoiceParser.DetectPackSize(name));
    }

    [Fact]
    public void Parse_MultipliesCartonsByPack()
    {
        const string text = """
            Aaha Food Warehouse Pty Ltd
            aahafood.com.au
            INV00000999 01/01/2026
            XYZ1 Curry Powder 50g *10pc Box 3 30.00 GST 90.00
            """;

        var result = new AahaFoodInvoiceParser().Parse(text);
        Assert.Single(result.Lines);
        Assert.Equal(3, result.Lines[0].CartonsReceived);
        Assert.Equal(10, result.Lines[0].UnitsPerCarton);
        Assert.Equal(30, result.Lines[0].ReceivedUnits);
        Assert.Equal(3.00m, result.Lines[0].UnitCost);
    }
}