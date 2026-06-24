using Supermarket.Infrastructure.Inventory;

namespace Supermarket.Tests;

public sealed class StockCodeXlsImportTests
{
    private const string SamplePath = @"C:\Users\Rupak\Downloads\Stock Items stock code.xls";

    [Fact]
    public void Parse_stock_items_xls_has_rows()
    {
        if (!File.Exists(SamplePath))
            return;

        using var stream = File.OpenRead(SamplePath);
        var rows = StockCodeMappingImportParser.Parse(stream, Path.GetFileName(SamplePath));

        Assert.NotEmpty(rows);
        Assert.True(rows.Count > 100, $"Expected many rows, got {rows.Count}");
        Assert.All(rows, r => Assert.False(string.IsNullOrWhiteSpace(r.StockCode)));
        Assert.All(rows, r => Assert.False(string.IsNullOrWhiteSpace(r.ProductName)));
    }
}
