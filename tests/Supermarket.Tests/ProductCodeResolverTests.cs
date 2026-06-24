using Supermarket.Application.Common;
using Supermarket.Domain.Entities;

namespace Supermarket.Tests;

public sealed class ProductCodeResolverTests
{
    [Fact]
    public void DefaultSkuFromBarcode_requires_eight_digits()
    {
        Assert.Equal("8901030865125", ProductCodeResolver.DefaultSkuFromBarcode("8901030865125"));
        Assert.Null(ProductCodeResolver.DefaultSkuFromBarcode("1234567"));
        Assert.Null(ProductCodeResolver.DefaultSkuFromBarcode(null));
    }

    [Fact]
    public void EnsureSku_fills_from_barcode_when_missing()
    {
        var product = new Product
        {
            StoreId = Guid.NewGuid(),
            Name = "Test",
            Category = "General",
            Barcode = "9300633626211",
            UnitPrice = 1m
        };

        ProductCodeResolver.EnsureSku(product);

        Assert.Equal("9300633626211", product.Sku);
    }

    [Fact]
    public void EnsureSku_keeps_explicit_sku()
    {
        var product = new Product
        {
            StoreId = Guid.NewGuid(),
            Name = "Produce",
            Category = "Fresh",
            Barcode = "9300633626211",
            Sku = "PRODUCE-01",
            UnitPrice = 1m
        };

        ProductCodeResolver.EnsureSku(product);

        Assert.Equal("PRODUCE-01", product.Sku);
    }

    [Fact]
    public void ResolveImportCode_prefers_barcode()
    {
        Assert.Equal("9300633626211", ProductCodeResolver.ResolveImportCode("9300633626211", "LEGACY"));
        Assert.Equal("LEGACY", ProductCodeResolver.ResolveImportCode(null, "LEGACY"));
    }

    [Fact]
    public void TryResolveFromLookups_matches_barcode_before_sku()
    {
        var product = new Product
        {
            StoreId = Guid.NewGuid(),
            Name = "Water",
            Category = "Drinks",
            Barcode = "9300633626211",
            Sku = "9300633626211",
            UnitPrice = 2m
        };

        var (byBarcode, bySku, byStockCode, byNormalized) = ProductCodeResolver.BuildLookups([product]);

        Assert.True(ProductCodeResolver.TryResolveFromLookups("9300633626211", byBarcode, bySku, byStockCode, byNormalized, out var match));
        Assert.Equal(product.Id, match.Id);
    }
}
