using Supermarket.Infrastructure.Inventory.Invoices;

namespace Supermarket.Tests;

public sealed class TajFreshcoSabriniInvoiceParserTests
{
    [Fact]
    public void Taj_ParsesUnitsDiscPriceAndFreeLine()
    {
        const string text = """
            Taj Indian Foods Pty Ltd
            Invoice No: INV-77705
            Invoice Date: 12/07/2026
            1.00 24 ALOO MASALA CHIPS 24 PKT 0.0% 2.45 58.80
            1.00 6 PICKLE MIXED 6JAR 908 G 8.40 50.40 0.0% 8.40 0% 50.40
            2.00 12 COCKTAIL ALOO TIKKI 1.6KG 6PkT 0.0% 16.45 197.40
            1.00 12 SABUDANA TIKKI 12 PKT 320g 5+1 5.25 63.00 100.0% 0.00 0% 0.00
            29.00 Total Cartons
            """;

        var parser = new TajInvoiceParser();
        Assert.True(parser.CanParse(text, null));
        var result = parser.Parse(text);

        Assert.Equal("INV-77705", result.InvoiceNumber);
        Assert.Equal(4, result.Lines.Count);

        var chips = result.Lines[0];
        Assert.Equal(24, chips.ReceivedUnits);
        Assert.Equal(2.45m, chips.UnitCost);
        Assert.Equal(58.80m, chips.LineTotal);

        var pickle = result.Lines[1];
        Assert.Equal(6, pickle.ReceivedUnits);
        Assert.Equal(8.40m, pickle.UnitCost);

        var tikki = result.Lines[2];
        Assert.Equal(12, tikki.ReceivedUnits);
        Assert.Equal(16.45m, tikki.UnitCost);
        Assert.Equal(197.40m, tikki.LineTotal);

        var free = result.Lines[3];
        Assert.True(free.IsFree);
        Assert.Equal(0m, free.UnitCost);
        Assert.Equal(0m, free.LineTotal);
        Assert.Equal(12, free.ReceivedUnits);
    }

    [Fact]
    public void Freshco_ParsesQtyRateAndPackFromName()
    {
        const string text = """
            FRESHCO FOODS VICTORIA
            www.freshcofoods.com.au
            Tax Invoice # V43814
            25/05/2026
            Description Qty Unit Rate GST GST AMT Amount
            TAPAL DANEDAR TEA 900G (12PKT) - 1CTN 12 PKT 12.75 FRE 0.00 153.00
            JELLY MANGO 70G AHMED 12 PKT 0.95 FRE 0.00 11.40
            GHEE 5L (3JAR) *SINGH** - 3 JAR 3 JAR 66.95 FRE 0.00 200.85
            """;

        var parser = new FreshcoInvoiceParser();
        Assert.True(parser.CanParse(text, "Freshco Foods"));
        var result = parser.Parse(text);

        Assert.Equal(3, result.Lines.Count);
        Assert.Equal(12, result.Lines[0].ReceivedUnits);
        Assert.Equal(12.75m, result.Lines[0].UnitCost);
        Assert.Equal(153.00m, result.Lines[0].LineTotal);
        Assert.Equal(12, result.Lines[0].UnitsPerCarton);

        Assert.Equal(12, result.Lines[1].ReceivedUnits);
        Assert.Equal(0.95m, result.Lines[1].UnitCost);

        Assert.Equal(3, result.Lines[2].ReceivedUnits);
        Assert.Equal(66.95m, result.Lines[2].UnitCost);
        Assert.Equal(3, result.Lines[2].UnitsPerCarton);
    }

    [Fact]
    public void Sabrini_ParsesCtnOfAndEach()
    {
        const string text = """
            Sabrini Foods Pty Ltd
            IS142094 18/06/2026 ASH003
            ITEM CODE DESCRIPTION QTY PACK
            L CPK1001 Chickpea Kabuli (10mm) 1kg / Pattu 1 Ctn Of 15 $73.50 $73.50 $4.90 $73.50
            L RKL02 Red Kidney Beans Light 2kg / Pattu 2 Ctn Of 8 $61.60 $61.60 $7.70 $123.20
            Discount - Pattu Discount - Pattu $109.87 $109.87
            R SM20 Masuri Rice/Pattu 20 kg 5 Each $34.00 $34.00 $34.00 $170.00
            """;

        var parser = new SabriniInvoiceParser();
        Assert.True(parser.CanParse(text, null));
        var result = parser.Parse(text);

        Assert.Equal("IS142094", result.InvoiceNumber);
        Assert.Equal(3, result.Lines.Count);
        Assert.Contains(result.Warnings, w => w.Contains("discount", StringComparison.OrdinalIgnoreCase));

        Assert.Equal("CPK1001", result.Lines[0].SupplierCode);
        Assert.Equal(15, result.Lines[0].ReceivedUnits);
        Assert.Equal(4.90m, result.Lines[0].UnitCost);
        Assert.Equal(73.50m, result.Lines[0].LineTotal);

        Assert.Equal(16, result.Lines[1].ReceivedUnits);
        Assert.Equal(7.70m, result.Lines[1].UnitCost);
        Assert.Equal(123.20m, result.Lines[1].LineTotal);

        Assert.Equal(5, result.Lines[2].ReceivedUnits);
        Assert.Equal(34.00m, result.Lines[2].UnitCost);
        Assert.Equal(170.00m, result.Lines[2].LineTotal);
        Assert.Equal("EACH", result.Lines[2].UnitType);
    }

    [Fact]
    public void Sabrini_NormalizeSpacedWords_RejoinsSplitLetters()
    {
        Assert.Equal("Urid Whole Black", SabriniInvoiceParser.NormalizeSpacedWords("Ur id Whole Black"));
        Assert.Equal("Red Kidney Beans Dark", SabriniInvoiceParser.NormalizeSpacedWords("Red Kidney Beans Dar k"));
    }
}
