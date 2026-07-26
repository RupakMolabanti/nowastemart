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
}