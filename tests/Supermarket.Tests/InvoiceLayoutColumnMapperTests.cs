using Supermarket.Application.Inventory;

namespace Supermarket.Tests;

public sealed class InvoiceLayoutColumnMapperTests
{
    [Fact]
    public void Apply_maps_name_qty_unit_cost_and_total()
    {
        var cells = new IReadOnlyList<string>[]
        {
            new[] { "Description", "Qty", "Rate", "Amount" },
            new[] { "Green Cardamom 50g", "12", "3.50", "42.00" },
            new[] { "Black Cardamom 100g", "6", "4.00", "24.00" },
            new[] { "Subtotal", "", "", "66.00" },
        };

        var lines = InvoiceLayoutColumnMapper.Apply(cells, headerRowIndex: 0, nameCol: 0, qtyCol: 1, unitCostCol: 2, lineTotalCol: 3);

        Assert.Equal(2, lines.Count);
        Assert.Equal("Green Cardamom 50g", lines[0].CleanedName);
        Assert.Equal(12, lines[0].ReceivedUnits);
        Assert.Equal(3.50m, lines[0].UnitCost);
        Assert.Equal(42.00m, lines[0].LineTotal);
        Assert.Equal(6, lines[1].ReceivedUnits);
        Assert.Equal(4.00m, lines[1].UnitCost);
    }

    [Fact]
    public void Apply_infers_unit_cost_from_line_total()
    {
        var cells = new IReadOnlyList<string>[]
        {
            new[] { "Item", "Qty", "Total" },
            new[] { "Moong Dal 1kg", "10", "85.00" },
        };

        var lines = InvoiceLayoutColumnMapper.Apply(cells, 0, 0, 1, null, 2);
        Assert.Single(lines);
        Assert.Equal(10, lines[0].ReceivedUnits);
        Assert.Equal(8.50m, lines[0].UnitCost);
        Assert.Equal(85.00m, lines[0].LineTotal);
    }

    [Fact]
    public void GuessMapping_finds_common_headers()
    {
        var cells = new IReadOnlyList<string>[]
        {
            new[] { "Product Description", "Quantity", "Unit Price", "Line Amount" },
            new[] { "Widget", "2", "1.00", "2.00" },
        };

        var guess = InvoiceLayoutColumnMapper.GuessMapping(cells);
        Assert.NotNull(guess);
        Assert.Equal(0, guess!.HeaderRowIndex);
        Assert.Equal(0, guess.NameCol);
        Assert.Equal(1, guess.QtyCol);
        Assert.Equal(2, guess.UnitCostCol);
        Assert.Equal(3, guess.LineTotalCol);
    }

    [Fact]
    public void Apply_maps_gst_column_to_tax_type()
    {
        var cells = new IReadOnlyList<string>[]
        {
            new[] { "Description", "Qty", "Rate", "GST", "Amount" },
            new[] { "Five star chocolate", "1", "24.00", "GST", "24.00" },
            new[] { "Perk Chocolate", "1", "15.00", "GST Free", "15.00" },
        };

        var lines = InvoiceLayoutColumnMapper.Apply(
            cells, headerRowIndex: 0, nameCol: 0, qtyCol: 1, unitCostCol: 2, lineTotalCol: 4, taxCol: 3);

        Assert.Equal(2, lines.Count);
        Assert.Equal("Gst", lines[0].TaxType);
        Assert.Equal("GstFree", lines[1].TaxType);
    }

    [Fact]
    public void GuessMapping_detects_gst_column()
    {
        var cells = new IReadOnlyList<string>[]
        {
            new[] { "ITEM DESCRIPTION", "QTY", "RATE", "GST", "AMOUNT" },
            new[] { "Widget", "2", "1.00", "GST", "2.00" },
        };

        var guess = InvoiceLayoutColumnMapper.GuessMapping(cells);
        Assert.NotNull(guess);
        Assert.Equal(3, guess!.TaxCol);
        Assert.Equal(4, guess.LineTotalCol);
    }

    [Theory]
    [InlineData("GST", "Gst")]
    [InlineData("GST Free", "GstFree")]
    [InlineData("Exempt", "GstFree")]
    [InlineData("", null)]
    public void NormalizeTaxType_maps_common_labels(string raw, string? expected)
    {
        Assert.Equal(expected, InvoiceLayoutColumnMapper.NormalizeTaxType(raw));
    }
    [Fact]
    public void Apply_maps_gst_amount_when_present_otherwise_null()
    {
        var cells = new IReadOnlyList<string>[]
        {
            new[] { "Description", "Qty", "Rate", "GST", "GST Amount", "Amount" },
            new[] { "Taxable item", "2", "10.00", "GST", "2.00", "20.00" },
            new[] { "Free item", "1", "5.00", "GST Free", "", "5.00" },
        };

        var lines = InvoiceLayoutColumnMapper.Apply(
            cells, 0, 0, 1, 2, 5, taxCol: 3, taxAmountCol: 4);

        Assert.Equal(2, lines.Count);
        Assert.Equal("Gst", lines[0].TaxType);
        Assert.Equal(2.00m, lines[0].TaxAmount);
        Assert.Equal("GstFree", lines[1].TaxType);
        Assert.Null(lines[1].TaxAmount);
    }

    [Fact]
    public void GuessMapping_detects_gst_amount_column()
    {
        var cells = new IReadOnlyList<string>[]
        {
            new[] { "Item", "Qty", "Price", "GST Amount", "Total" },
            new[] { "Widget", "1", "11.00", "1.00", "11.00" },
        };

        var guess = InvoiceLayoutColumnMapper.GuessMapping(cells);
        Assert.NotNull(guess);
        Assert.Equal(3, guess!.TaxAmountCol);
    }
}