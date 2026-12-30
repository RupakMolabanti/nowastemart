using Supermarket.Infrastructure.Inventory.Invoices;

namespace Supermarket.Tests;

public sealed class InvoiceTextChunkerTests
{
    [Fact]
    public void Long_multi_page_invoice_is_split_into_small_sections()
    {
        var text = """
            [[page 1]]
            CHETAK MELBOURNE
            Invoice 323399
            1 0 * CAS BBR Bhagwati Bajri Rotla 5pc(24) 54.00 0.00
            1 1 CAS BPR Bhagwati Patra 255g(12) 30.00 30.00
            1 1 CAS BR38 Deep Bre F.P.GarlicNaan12Pc(8) 66.00 132.00
            1 1 CAS BR67 Deep Bre MethiParatha FP20P(8) 79.60 159.20
            1 1 CAS BR39 Deep Bre FP AlooParatha16PC(8) 79.60 159.20
            1 1 CAS BR55 Deep Bre Gobi Paratha 4Pcs(24) 70.80 70.80
            1 1 CAS BR56 Deep Bre Mooli Paratha 4Pcs(24) 70.80 70.80
            1 1 CAS DBPT Deep F A Bread Pakora6pc(8) 44.00 44.00
            1 1 CAS 30HDV Deep F A FP Dahi Vada 30pcs(8) 55.60 55.60
            1 1 CAS DF11 Deep F A Patra 400g(24) 60.00 60.00
            1 1 CAS DABP Deep F B Amd.BhakriPizza260(12) 59.88 59.88
            1 1 CAS DABP3 Deep F B FPAmdBhakriPizza(8) 127.60 127.60
            [[page 2]]
            CHETAK MELBOURNE
            1 1 CAS ILK Deep F S Lilva Kachori709g(6) 45.00 45.00
            1 1 CAS FC11 Deep Fro CoconutChutney283g(12) 30.00 60.00
            """;

        var chunks = InvoiceTextChunker.Split(text);

        Assert.True(chunks.Count >= 2);
        Assert.Contains(chunks, chunk => chunk.Contains("DABP3", StringComparison.Ordinal));
        Assert.Contains(chunks, chunk => chunk.Contains("ILK", StringComparison.Ordinal));
        Assert.All(chunks, chunk => Assert.True(InvoiceTextChunker.CountProductRows(chunk) <= InvoiceTextChunker.MaxProductRowsPerChunk));
        Assert.Equal(14, chunks.Sum(InvoiceTextChunker.CountProductRows));
    }
}
