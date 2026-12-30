using Supermarket.Application.Inventory;

namespace Supermarket.Tests;

public sealed class InvoiceCatalogMatcherTests
{
    private static readonly InvoiceCatalogMatcher.CatalogProduct Milk = new(
        Guid.Parse("11111111-1111-1111-1111-111111111111"),
        "Full Cream Milk 2L",
        "full cream milk 2l",
        "9300123456789",
        "MILK2",
        "MILK2",
        "Dairy & Eggs",
        4.5m,
        6);

    private static readonly InvoiceCatalogMatcher.CatalogProduct Yogurt = new(
        Guid.Parse("22222222-2222-2222-2222-222222222222"),
        "Greek Yogurt 1kg",
        "greek yogurt 1kg",
        "9300987654321",
        "YOG1",
        "YOG1",
        "Dairy & Eggs",
        8m,
        2);

    [Fact]
    public void Barcode_wins_over_a_different_name()
    {
        var match = InvoiceCatalogMatcher.Find(
            "Something else",
            "9300123456789",
            null,
            [Milk, Yogurt],
            new Dictionary<string, Guid>());

        Assert.Equal("exact", match.Status);
        Assert.Equal(Milk.Id, match.Product?.Id);
    }

    [Fact]
    public void Remembered_supplier_code_is_an_exact_match()
    {
        var match = InvoiceCatalogMatcher.Find(
            "Supplier description",
            null,
            "AB-44",
            [Milk, Yogurt],
            new Dictionary<string, Guid>(StringComparer.OrdinalIgnoreCase) { ["AB-44"] = Yogurt.Id });

        Assert.Equal("exact", match.Status);
        Assert.Equal(Yogurt.Id, match.Product?.Id);
    }

    [Fact]
    public void Close_name_is_only_a_possible_match()
    {
        var match = InvoiceCatalogMatcher.Find(
            "Greek Yogurt Natural 1kg",
            null,
            null,
            [Milk, Yogurt],
            new Dictionary<string, Guid>());

        Assert.Equal("possible_match", match.Status);
        Assert.Equal(Yogurt.Id, match.Product?.Id);
    }

    [Fact]
    public void Different_pack_size_is_not_a_possible_match()
    {
        var halfLitre = new InvoiceCatalogMatcher.CatalogProduct(
            Guid.Parse("33333333-3333-3333-3333-333333333333"),
            "Amul Ghee 500ml",
            "amul ghee 500ml",
            null,
            "GHEE500",
            "GHEE500",
            "Dairy & Eggs",
            9m,
            1);
        var oneKilo = halfLitre with
        {
            Id = Guid.Parse("44444444-4444-4444-4444-444444444444"),
            Name = "Amul Ghee 1kg",
            NormalizedName = "amul ghee 1kg",
            StockCode = "GHEE1",
            Sku = "GHEE1"
        };

        var match = InvoiceCatalogMatcher.Find(
            "Amul Ghee 1/2 ltr x 24",
            null,
            null,
            [halfLitre, oneKilo],
            new Dictionary<string, Guid>());

        Assert.Equal("possible_match", match.Status);
        Assert.Equal(halfLitre.Id, match.Product?.Id);
    }

    [Fact]
    public void Unknown_product_is_unmatched()
    {
        var match = InvoiceCatalogMatcher.Find(
            "Saffron Threads",
            "9311111111111",
            "ZZ-1",
            [Milk, Yogurt],
            new Dictionary<string, Guid>());

        Assert.Equal("unmatched", match.Status);
        Assert.Null(match.Product);
    }
}
