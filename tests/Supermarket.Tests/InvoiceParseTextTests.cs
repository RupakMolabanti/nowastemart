using Supermarket.Infrastructure.Inventory.Invoices;

namespace Supermarket.Tests;

public class InvoiceParseTextTests
{
    [Fact]
    public void TextPdfBodyIsUsable()
    {
        var text = """
            [[page 1]]
            Chetak invoice 00473877
            DABUR HONEY 250G 12 4.50 54.00
            AMUL GHEE 1 LTR 6 18.20 109.20
            TAJ BASMATI RICE 5KG 4 22.00 88.00
            Delivery note for warehouse picking and restock of this order
            Please receive the listed cartons and units against this invoice
            """;

        Assert.True(InvoiceParseService.HasUsableInvoiceText(text));
    }

    [Fact]
    public void PageMarkersAloneAreNotUsableText()
    {
        var text = string.Join('\n', Enumerable.Range(1, 20).Select(page => $"[[page {page}]]"));

        Assert.False(InvoiceParseService.HasUsableInvoiceText(text));
    }

    [Fact]
    public void ShortExtractedTextIsNotUsable()
    {
        Assert.False(InvoiceParseService.HasUsableInvoiceText("[[page 1]]\nScan only"));
        Assert.False(InvoiceParseService.HasUsableInvoiceText(null));
    }
}
