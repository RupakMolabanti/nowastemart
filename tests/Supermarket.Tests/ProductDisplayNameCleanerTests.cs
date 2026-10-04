using Supermarket.Application.Common;

namespace Supermarket.Tests;

public sealed class ProductDisplayNameCleanerTests
{
    [Fact]
    public void ForCustomer_re_cleans_shouty_display_name()
    {
        var name = ProductDisplayNameCleaner.ForCustomer("AASHIRVAAD ATTA 10KG", "AASHIRVAAD ATTA 10KG");
        Assert.DoesNotContain("AASHIRVAAD ATTA", name);
        Assert.Contains("Atta", name, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public void Clean_expands_onion_abbreviation_o()
    {
        var name = ProductDisplayNameCleaner.Clean("PANEER O PARATHA").DisplayName;
        Assert.Contains("Onion", name);
        Assert.Contains("Paneer", name);
        Assert.Contains("Paratha", name);
    }
}