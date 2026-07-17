using Supermarket.Infrastructure.Inventory.Invoices;

namespace Supermarket.Tests;

public sealed class ChetakInvoiceParserTests
{
    private readonly ChetakInvoiceParser _parser = new();

    [Fact]
    public void SplitNameAndUnits_ExtractsPackCount()
    {
        var (name, units) = ChetakInvoiceParser.SplitNameAndUnits("Bhagwati Bajri Rotla 5pc(24)");
        Assert.Equal("Bhagwati Bajri Rotla 5pc", name);
        Assert.Equal(24, units);
    }

    [Fact]
    public void CanParse_DetectsChetakSupplierOrText()
    {
        Assert.True(_parser.CanParse("anything", "Chetak Melbourne"));
        Assert.True(_parser.CanParse("Thank you for ordering with CHETAK MELBOURNE PTY LTD", null));
        Assert.False(_parser.CanParse("Taj Indian Foods invoice", "Taj Indian Foods"));
    }

    [Fact]
    public void Parse_SkipsUnreceived_ImportsPaidAndFree()
    {
        const string text = """
            7/09/2026 323399 1 of 5
            1 0 * CAS BBR Bhagwati Bajri Rotla 5pc(24) 54.00 0.00
            1 1 CAS BPR Bhagwati Patra 255g(12) 30.00 30.00
            2 2 CAS BR38 Deep Bre F.P.GarlicNaan12Pc(8) 66.00 132.00
            1 1 CAS DABP4 Deep F B AmdBhakriPizzaJain(8) 127.60 0.00
            * *** Free! *** *
            Please remember to write Invoice # 323399 on check or money order. TOTAL: 5,348.52
            Thank you for ordering with CHETAK MELBOURNE PTY LTD
            """;

        var result = _parser.Parse(text);

        Assert.Equal("323399", result.InvoiceNumber);
        Assert.Equal(3, result.Lines.Count);

        var patra = result.Lines[0];
        Assert.Equal("Bhagwati Patra 255g", patra.CleanedName);
        Assert.Equal("BPR", patra.SupplierCode);
        Assert.Equal(12, patra.UnitsPerCarton);
        Assert.Equal(1, patra.CartonsReceived);
        Assert.Equal(12, patra.ReceivedUnits);
        Assert.Equal(2.5m, patra.UnitCost);
        Assert.Equal(30.00m, patra.LineTotal);
        Assert.False(patra.IsFree);

        var naan = result.Lines[1];
        Assert.Equal(16, naan.ReceivedUnits);
        Assert.Equal(8.25m, naan.UnitCost);
        Assert.Equal(132.00m, naan.LineTotal);

        var free = result.Lines[2];
        Assert.True(free.IsFree);
        Assert.Equal(0m, free.UnitCost);
        Assert.Equal(0m, free.LineTotal);
        Assert.Equal(8, free.ReceivedUnits);

        Assert.Contains(result.Warnings, w => w.Contains("Skipped 1"));
    }

    [Fact]
    public void Parse_HandlesGluedPdfText()
    {
        const string glued =
            "7/09/2026 323399 1 of 5 " +
            "1 1 CAS BPR Bhagwati Patra 255g(12) 30.00 30.00 " +
            "1 1 CAS DABP4 Deep F B AmdBhakriPizzaJain(8) 127.60 0.00 " +
            "* *** Free! *** * " +
            "Please remember to write Invoice # 323399 on check";

        var result = _parser.Parse(glued);
        Assert.Equal(2, result.Lines.Count);
        Assert.Equal("323399", result.InvoiceNumber);
        Assert.True(result.Lines[1].IsFree);
    }

    [Fact]
    public void Parse_HandlesPdfPigMergedPriceAndNextQty()
    {
        // Real PdfPig output glues "0.00" + "1" into "0.001"
        const string glued =
            "1 0 * CAS BBR Bhagwati Bajri Rotla 5pc(24) 54.00 0.001 1 CAS BPR Bhagwati Patra 255g(12) 30.00 30.002 2 CAS BR38 Deep Bre F.P.GarlicNaan12Pc(8) 66.00 132.00";

        var result = _parser.Parse(glued);
        Assert.Equal(2, result.Lines.Count);
        Assert.Equal("BPR", result.Lines[0].SupplierCode);
        Assert.Equal(12, result.Lines[0].ReceivedUnits);
        Assert.Equal("BR38", result.Lines[1].SupplierCode);
        Assert.Equal(16, result.Lines[1].ReceivedUnits);
    }

    [Fact]
    public void Parse_HandlesTaxSuffixWithSpaces()
    {
        const string text = """
            1 1 CAS 55M Mirch Ma AgraDalMooth340g(15) 45.00 45.00 + 4.50
            1 1 CAS CK8S Deep Chi CrshPeanutChikiBar(30) 22.50 22.50+ 2.25
            """;

        var result = _parser.Parse(text);
        Assert.Equal(2, result.Lines.Count);
        Assert.Equal(15, result.Lines[0].ReceivedUnits);
        Assert.Equal(45.00m, result.Lines[0].LineTotal);
        Assert.Equal(30, result.Lines[1].ReceivedUnits);
        Assert.Equal(22.50m, result.Lines[1].LineTotal);
    }
}
