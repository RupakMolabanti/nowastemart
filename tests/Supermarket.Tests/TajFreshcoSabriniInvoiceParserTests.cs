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
        Assert.Equal("Garlic Crushed /Pattu", SabriniInvoiceParser.NormalizeSpacedWords("Gar lic Cr ushed /Pattu"));
        Assert.Equal("Coriander Powder", SabriniInvoiceParser.NormalizeSpacedWords("Cor iander Powder"));
        Assert.Equal("Bhelpuri Chutney /Sabrini340gm", SabriniInvoiceParser.NormalizeSpacedWords("Bhelpur i Chutney /Sabr ini340gm"));
        Assert.Equal("Mint Chutney 930g x 12 / Sabrini", SabriniInvoiceParser.NormalizeSpacedWords("Mint Chutney 930g x 12 / Sabr ini"));
    }

    [Fact]
    public void Sabrini_ParsesMultiLetterCategoriesAndDiscountMoneyColumns()
    {
        // Representative rows from SABRINI30-07-2026 (IS145458) as PdfPig extracts them.
        const string text = """
            Sabrini Foods Pty Ltd
            ITEM CODE DESCRIPTION QTY PACK
            IS145458 30/07/2026 ASH003
            EC KWK Kewda Water /Pattu 180ml 1 Ctn Of 12 $22.20 $22.20 $1.85 $22.20
            GG GA350C Gar lic Cr ushed /Pattu 350gm 1 Ctn Of 12 $30.00 $30.00 $2.50 $30.00
            L BE02 Black Eye Bean 2kg / Pattu 1 Ctn Of 8 $66.40 $5.98 $60.42 $7.55 $60.42
            L CPK1001 Chickpea Kabuli (10mm) 1kg / Pattu 2 Ctn Of 15 $73.50 $73.50 $4.90 $147.00
            L CPK901 Chickpea Kabuli (9mm) 1kg / Pattu 2 Ctn Of 15 $36.00 $3.24 $32.76 $2.18 $65.52 4/05/2028
            PT 2BB Bombay Sandwich Spread /Pattu 280gm 1 Ctn Of 24 $69.30 $69.30 $2.89 $69.30 31/07/2027
            S AJW01 Ajwain Seed 1kg / Pattu 1 Ctn Of 10 $79.50 $5.57 $73.93 $7.39 $73.93 21/05/2028
            SB 2MC1 Mint Chutney 930g x 12 / Sabr ini 1 Ctn Of 12 $83.40 $5.40 $78.00 $6.50 $78.00 31/08/2027
            DISCOUNT $180.39 AUD
            AMOUNT DUE $5,361.39 AUD
            """;

        var parser = new SabriniInvoiceParser();
        Assert.True(parser.CanParse(text, null));
        var result = parser.Parse(text);

        Assert.Equal("IS145458", result.InvoiceNumber);
        Assert.Equal("30/07/2026", result.InvoiceDate);
        Assert.Equal(8, result.Lines.Count);
        Assert.DoesNotContain(result.Warnings, w => w.Contains("discount", StringComparison.OrdinalIgnoreCase));

        Assert.Equal("KWK", result.Lines[0].SupplierCode);
        Assert.Equal(12, result.Lines[0].ReceivedUnits);
        Assert.Equal(1.85m, result.Lines[0].UnitCost);
        Assert.Equal(22.20m, result.Lines[0].LineTotal);

        Assert.Equal("GA350C", result.Lines[1].SupplierCode);
        Assert.Equal("Garlic Crushed /Pattu 350gm", result.Lines[1].CleanedName);
        Assert.Equal(2.50m, result.Lines[1].UnitCost);

        // 5 money cols: list, disc, net, unit, amount
        Assert.Equal("BE02", result.Lines[2].SupplierCode);
        Assert.Equal(8, result.Lines[2].ReceivedUnits);
        Assert.Equal(7.55m, result.Lines[2].UnitCost);
        Assert.Equal(60.42m, result.Lines[2].CartonPrice);
        Assert.Equal(60.42m, result.Lines[2].LineTotal);

        Assert.Equal("CPK1001", result.Lines[3].SupplierCode);
        Assert.Equal(30, result.Lines[3].ReceivedUnits);
        Assert.Equal(147.00m, result.Lines[3].LineTotal);

        Assert.Equal("CPK901", result.Lines[4].SupplierCode);
        Assert.Equal(30, result.Lines[4].ReceivedUnits);
        Assert.Equal(2.18m, result.Lines[4].UnitCost);
        Assert.Equal(32.76m, result.Lines[4].CartonPrice);
        Assert.Equal(65.52m, result.Lines[4].LineTotal);
        Assert.Equal(new DateOnly(2028, 5, 4), result.Lines[4].ExpiryDate);

        Assert.Equal("2BB", result.Lines[5].SupplierCode);
        Assert.Equal(24, result.Lines[5].ReceivedUnits);
        Assert.Equal(new DateOnly(2027, 7, 31), result.Lines[5].ExpiryDate);

        Assert.Equal("AJW01", result.Lines[6].SupplierCode);
        Assert.Equal(7.39m, result.Lines[6].UnitCost);
        Assert.Equal(73.93m, result.Lines[6].CartonPrice);

        Assert.Equal("2MC1", result.Lines[7].SupplierCode);
        Assert.Equal(12, result.Lines[7].ReceivedUnits);
        Assert.Equal(6.50m, result.Lines[7].UnitCost);
        Assert.Equal(78.00m, result.Lines[7].CartonPrice);
        Assert.Equal(78.00m, result.Lines[7].LineTotal);
        Assert.Contains("Sabrini", result.Lines[7].CleanedName, StringComparison.Ordinal);
        Assert.Equal(new DateOnly(2027, 8, 31), result.Lines[7].ExpiryDate);
    }
}
