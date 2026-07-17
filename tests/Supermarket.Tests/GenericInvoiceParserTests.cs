using Supermarket.Infrastructure.Inventory.Invoices;

namespace Supermarket.Tests;

public sealed class GenericInvoiceParserTests
{
    private readonly GenericInvoiceParser _parser = new();

    [Fact]
    public void CanParse_RequiresInvoiceLikeContent()
    {
        Assert.False(_parser.CanParse("", "Some Supplier"));
        Assert.False(_parser.CanParse("hello world", null));
        Assert.True(_parser.CanParse("""
            Description Qty Rate Amount
            Widget Pack 12 2.50 30.00
            Gadget Box 6 4.00 24.00
            """, null));
    }

    [Fact]
    public void FindHeaderIndex_ScoresCommonSynonyms()
    {
        var lines = new List<string>
        {
            "Tax Invoice",
            "Description Qty Unit Rate Amount",
            "Widget 12 PKT 2.50 30.00"
        };
        Assert.Equal(1, GenericInvoiceParser.FindHeaderIndex(lines));
    }

    [Fact]
    public void Parse_ExtractsNameQtyUnitCostAndTotal()
    {
        const string text = """
            Acme Foods Pty Ltd
            Invoice No: ACM-1001
            Invoice Date: 01/06/2026
            Description Qty Rate Amount
            TAPAL DANEDAR TEA 900G (12PKT) 12 12.75 153.00
            JELLY MANGO 70G AHMED 12 0.95 11.40
            Subtotal 164.40
            """;

        var result = _parser.Parse(text);
        Assert.Equal("ACM-1001", result.InvoiceNumber);
        Assert.Equal(2, result.Lines.Count);
        Assert.Contains(result.Warnings, w => w.Contains("best-effort", StringComparison.OrdinalIgnoreCase));

        Assert.Contains("TAPAL DANEDAR TEA", result.Lines[0].CleanedName, StringComparison.OrdinalIgnoreCase);
        Assert.Equal(12, result.Lines[0].ReceivedUnits);
        Assert.Equal(12.75m, result.Lines[0].UnitCost);
        Assert.Equal(153.00m, result.Lines[0].LineTotal);

        Assert.Equal(12, result.Lines[1].ReceivedUnits);
        Assert.Equal(0.95m, result.Lines[1].UnitCost);
        Assert.Equal(11.40m, result.Lines[1].LineTotal);
    }

    [Fact]
    public void Parse_HandlesCtnOfPackExpansion()
    {
        const string text = """
            ITEM CODE DESCRIPTION QTY PACK AMOUNT
            L CPK1001 Chickpea Kabuli 1kg 1 Ctn Of 15 $73.50 $73.50 $4.90 $73.50
            """;

        var result = _parser.Parse(text);
        Assert.Single(result.Lines);
        Assert.Equal(15, result.Lines[0].ReceivedUnits);
        Assert.Equal(4.90m, result.Lines[0].UnitCost);
        Assert.Equal(73.50m, result.Lines[0].LineTotal);
    }

    [Fact]
    public void TryParseRow_IgnoresNonProductLines()
    {
        Assert.Null(GenericInvoiceParser.TryParseRow("Subtotal 100.00"));
        Assert.Null(GenericInvoiceParser.TryParseRow("100.00"));
        Assert.NotNull(GenericInvoiceParser.TryParseRow("ONION KACHORI 20 6.30 126.00"));
    }
}
