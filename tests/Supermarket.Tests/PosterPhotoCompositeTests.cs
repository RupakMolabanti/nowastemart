using SkiaSharp;
using Supermarket.Application.Posters.Models;
using Supermarket.Infrastructure.Posters;

namespace Supermarket.Tests;

public sealed class PosterPhotoCompositeTests
{
    [Fact]
    public void Compose_embeds_exact_product_pixels_not_a_redraw()
    {
        // Distinctive solid colour product photo — must appear in the poster card region.
        using var product = new SKBitmap(200, 280);
        product.Erase(new SKColor(255, 200, 0)); // yellow tin stand-in
        using var encoded = product.Encode(SKEncodedImageFormat.Png, 100);
        var productBytes = encoded.ToArray();

        var png = PosterPhotoComposite.Compose(
            backgroundPng: null,
            productBytes,
            new PosterGenerationRequest
            {
                ProductName = "AMUL COW GHEE 1LTR",
                OriginalPrice = 16.99m,
                SalePrice = 13.99m,
                OfferType = "special_offer",
                StoreName = "Ashok Bombay",
                StoreAddress = "Test St",
                ValidUntil = "02/10/2026",
                ShowDiscountPercent = true,
                DiscountPercent = 18,
            });

        Assert.NotEmpty(png);
        using var poster = SKBitmap.Decode(png);
        Assert.NotNull(poster);
        Assert.Equal(PosterPhotoComposite.Width, poster!.Width);
        Assert.Equal(PosterPhotoComposite.Height, poster.Height);

        // Sample near the centre of the product card (approx. canvas mid of card area).
        var sample = poster.GetPixel(PosterPhotoComposite.Width / 2, 520);
        Assert.True(
            sample.Red > 200 && sample.Green > 150 && sample.Blue < 80,
            $"Expected yellow product pixels in poster card, got {sample}");
    }
}