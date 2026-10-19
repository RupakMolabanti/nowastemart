using Supermarket.Application.Inventory;

namespace Supermarket.Tests;

public sealed class CatalogCategoryTaxonomyTests
{
    [Theory]
    [InlineData("Rice", "Rice")]
    [InlineData("Basmati Rice", "Rice")]
    [InlineData("Non Basmati Rice", "Rice")]
    [InlineData("General / Basmati Rice", "Rice")]
    [InlineData("Milk", "Dairy & Eggs")]
    [InlineData("Namkeen", "Snacks & Namkeen")]
    [InlineData("General / Oil & Ghee", "Cooking Oils & Ghee")]
    [InlineData("Tea/Coffee", "Beverages")]
    [InlineData("Household", "Household")]
    [InlineData("Groceries General", "General")]
    [InlineData("Other", "General")]
    [InlineData("KURKURE /LAYS", "Snacks & Namkeen")]
    [InlineData("Oms snacks", "Snacks & Namkeen")]
    [InlineData("pooja products", "Pooja Items")]
    [InlineData("icecream", "Frozen Foods")]
    [InlineData("vegies", "Fresh Fruits & Vegetables")]
    public void Legacy_labels_map_to_the_department_customers_open(string stored, string department)
    {
        Assert.Equal(department, CatalogCategoryTaxonomy.NormalizeParent(stored));
    }
}
