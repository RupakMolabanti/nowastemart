using Supermarket.Infrastructure.Storage;

namespace Supermarket.Tests;

public sealed class ImageVariantPathsTests
{
    [Fact]
    public void ToVariantUrl_rewrites_azure_blob_to_card_webp()
    {
        var url = "https://acct.blob.core.windows.net/product-images/abc123def.jpg";
        Assert.Equal(
            "https://acct.blob.core.windows.net/product-images/abc123def-card.webp",
            ImageVariantPaths.ToVariantUrl(url, "card"));
        Assert.Equal(
            "https://acct.blob.core.windows.net/product-images/abc123def-detail.webp",
            ImageVariantPaths.ToVariantUrl(url, "detail"));
    }

    [Fact]
    public void ToVariantUrl_leaves_wordpress_and_existing_variants()
    {
        var wp = "https://shop.example/wp-content/uploads/2024/a.jpg";
        Assert.Equal(wp, ImageVariantPaths.ToVariantUrl(wp, "card"));

        var already = "https://acct.blob.core.windows.net/product-images/abc-card.webp";
        Assert.Equal(already, ImageVariantPaths.ToVariantUrl(already, "card"));
    }

    [Fact]
    public void CardBlobName_from_original()
    {
        Assert.Equal("abc-card.webp", ImageVariantPaths.CardBlobName("abc.jpg"));
        Assert.Equal("abc-detail.webp", ImageVariantPaths.DetailBlobName("abc.png"));
    }
}
