using Supermarket.Infrastructure.Inventory.Invoices;

namespace Supermarket.Tests;

public sealed class ChmFoodsInvoiceParserTests
{
    private readonly ChmFoodsInvoiceParser _parser = new();

    /// <summary>Representative PdfPig extract from Royal gold (1).pdf / CHMFOODS ORD-016299.</summary>
    private const string SampleInvoice = """
        CHMFOODS PTY LTD
        42 Whitfield Blvd
        Cranbourne VIC 3977
        +61 422318713
        chmfoodsmel@gmail.com
        ABN 65654445244
        Tax Invoice
        INVOICE TO SHIP TO INVOICE NO. ORD-016299
        DATE 20/07/2026
        Ashok's Bombay Supermarket Ashok's Bombay Supermarket
        DUE DATE 19/08/2026
        BALANCE AUD 2114.70
        # ITEM DESCRIPTION QTY RATE GST AMOUNT
        Five star chocolate 20.2 gm (40 In a Outer) 40 In a outer
        1 1 24.00 GST 24.00
        Perk Choclate (30PCx20.6G) 1 OUTER(30
        2 1 15.00 GST Free 15.00
        PCx20.6G)
        BIGEN POWER HAIR COLOR N20 12 IN Sleeve
        3 12 2.75 GST Free 33.00
        Boroline 20gm Tube
        4 12 1.75 GST 21.00
        Castor oil 100 gm 12 in a OUTER
        5 12 1.75 GST Free 21.00
        MOOV CREAM 50G SINGLE UNIT(12
        14 6 5.00 GST Free 30.00
        in outer)
        Patanjali AloeVera F/Gel(GREEN) 150ml SINGLE PIECE,60
        16 6 2.80 GST 16.80
        IN BOX
        RED LABEL NATURAL CARE TEA 1 KG 12 PCS IN A BOX
        19 1 150.00 GST Free 150.00
        Chakki Atta (2x10Kg) 2 BAGS IN 1
        22 20 26.00 GST Free 520.00
        MASTER BAG
        Page 1 of 2

        # ITEM DESCRIPTION QTY RATE GST AMOUNT
        RG Multigrain Atta (2x10Kg) 2 Bags In Master
        24 10 30.00 GST Free 300.00
        Bag
        CHINGS SCHEZWAN CHUTNEY 1KG X 12 PCS
        34 1 54.00 GST Free 54.00
        SUBTOTAL (WITH GST) 2114.70
        GST 29.04
        TOTAL (WITH GST) 2114.70
        CURRENT INVOICE BALANCE 2114.70
        AUD 2114.70
        Bank Details
        Account Name: CHMFOODS PTY LTD
        """;

    [Fact]
    public void CanParse_DetectsChmFoodsAndRoyalGold()
    {
        Assert.True(_parser.CanParse("", "Royal Gold"));
        Assert.True(_parser.CanParse("", "CHMFOODS"));
        Assert.True(_parser.CanParse(SampleInvoice, null));
        Assert.False(_parser.CanParse("Some other invoice Description Qty Rate", null));
        Assert.False(_parser.CanParse("", "Chetak"));
    }

    [Fact]
    public void Parse_ReadsWrappedDescriptionsQtyAndCost()
    {
        var result = _parser.Parse(SampleInvoice);

        Assert.Equal("ORD-016299", result.InvoiceNumber);
        Assert.Equal("20/07/2026", result.InvoiceDate);
        Assert.Equal("CHMFOODS / Royal Gold", result.SupplierHint);
        Assert.Equal(11, result.Lines.Count);

        Assert.Contains("Five star chocolate", result.Lines[0].CleanedName, StringComparison.OrdinalIgnoreCase);
        Assert.Equal(1, result.Lines[0].ReceivedUnits);
        Assert.Equal(24.00m, result.Lines[0].UnitCost);
        Assert.Equal(24.00m, result.Lines[0].LineTotal);
        Assert.Equal("Gst", result.Lines[0].TaxType);
        Assert.Null(result.Lines[0].TaxAmount);

        Assert.Contains("Perk Choclate", result.Lines[1].CleanedName, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("PCx20.6G)", result.Lines[1].CleanedName, StringComparison.OrdinalIgnoreCase);
        Assert.Equal(1, result.Lines[1].ReceivedUnits);
        Assert.Equal(15.00m, result.Lines[1].UnitCost);
        Assert.Equal("GstFree", result.Lines[1].TaxType);

        Assert.Contains("BIGEN POWER HAIR COLOR", result.Lines[2].CleanedName, StringComparison.OrdinalIgnoreCase);
        Assert.Equal(12, result.Lines[2].ReceivedUnits);
        Assert.Equal(2.75m, result.Lines[2].UnitCost);
        Assert.Equal(33.00m, result.Lines[2].LineTotal);
        Assert.Equal("GstFree", result.Lines[2].TaxType);

        Assert.Contains("MOOV CREAM", result.Lines[5].CleanedName, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("in outer)", result.Lines[5].CleanedName, StringComparison.OrdinalIgnoreCase);
        Assert.Equal(6, result.Lines[5].ReceivedUnits);
        Assert.Equal(5.00m, result.Lines[5].UnitCost);

        Assert.Contains("Patanjali", result.Lines[6].CleanedName, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("IN BOX", result.Lines[6].CleanedName, StringComparison.OrdinalIgnoreCase);
        Assert.Equal(6, result.Lines[6].ReceivedUnits);
        Assert.Equal(2.80m, result.Lines[6].UnitCost);
        Assert.Equal("Gst", result.Lines[6].TaxType);

        Assert.Equal(1, result.Lines[7].ReceivedUnits);
        Assert.Equal(150.00m, result.Lines[7].UnitCost);

        Assert.Contains("Chakki Atta", result.Lines[8].CleanedName, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("MASTER BAG", result.Lines[8].CleanedName, StringComparison.OrdinalIgnoreCase);
        Assert.Equal(20, result.Lines[8].ReceivedUnits);
        Assert.Equal(26.00m, result.Lines[8].UnitCost);
        Assert.Equal(520.00m, result.Lines[8].LineTotal);

        Assert.Contains("RG Multigrain Atta", result.Lines[9].CleanedName, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("Bag", result.Lines[9].CleanedName, StringComparison.OrdinalIgnoreCase);
        Assert.Equal(10, result.Lines[9].ReceivedUnits);
        Assert.Equal(30.00m, result.Lines[9].UnitCost);

        Assert.Contains("CHINGS SCHEZWAN CHUTNEY", result.Lines[10].CleanedName, StringComparison.OrdinalIgnoreCase);
        Assert.Equal(1, result.Lines[10].ReceivedUnits);
        Assert.Equal(54.00m, result.Lines[10].UnitCost);
    }

    [Fact]
    public void Parse_SkipsFooterTotals()
    {
        var result = _parser.Parse(SampleInvoice);
        Assert.DoesNotContain(result.Lines, l => l.CleanedName.Contains("SUBTOTAL", StringComparison.OrdinalIgnoreCase));
        Assert.DoesNotContain(result.Lines, l => l.CleanedName.Contains("BALANCE", StringComparison.OrdinalIgnoreCase));
        Assert.DoesNotContain(result.Lines, l => l.CleanedName.Equals("AUD", StringComparison.OrdinalIgnoreCase));
    }

    [Fact]
    public void IsContinuation_DetectsPackFragmentsOnly()
    {
        Assert.True(ChmFoodsInvoiceParser.IsContinuation("PCx20.6G)"));
        Assert.True(ChmFoodsInvoiceParser.IsContinuation("in outer)"));
        Assert.True(ChmFoodsInvoiceParser.IsContinuation("IN BOX"));
        Assert.True(ChmFoodsInvoiceParser.IsContinuation("MASTER BAG"));
        Assert.True(ChmFoodsInvoiceParser.IsContinuation("Bag"));
        Assert.False(ChmFoodsInvoiceParser.IsContinuation("BIGEN POWER HAIR COLOR N20 12 IN Sleeve"));
        Assert.False(ChmFoodsInvoiceParser.IsContinuation("3 12 2.75 GST Free 33.00"));
        Assert.False(ChmFoodsInvoiceParser.IsContinuation("SUBTOTAL (WITH GST) 2114.70"));
    }
}
