using Supermarket.Infrastructure.AI;

namespace Supermarket.Tests;

public sealed class OpenAiImageModelHelperTests
{
    [Theory]
    [InlineData("gpt-image-2", "standard", "medium")]
    [InlineData("gpt-image-2", "hd", "high")]
    [InlineData("gpt-image-1.5", "high", "high")]
    [InlineData("dall-e-3", "standard", "standard")]
    [InlineData("dall-e-3", "high", "hd")]
    public void NormalizeGenerationQuality_maps_legacy_values(string model, string input, string expected)
    {
        Assert.Equal(expected, OpenAiImageModelHelper.NormalizeGenerationQuality(model, input));
    }

    [Fact]
    public void NormalizeGenerationSize_maps_dalle_portrait_to_gpt_portrait()
    {
        Assert.Equal("1024x1536", OpenAiImageModelHelper.NormalizeGenerationSize("gpt-image-2", "1024x1792"));
    }

    [Fact]
    public void IsGptImageModel_detects_gpt_image_models()
    {
        Assert.True(OpenAiImageModelHelper.IsGptImageModel("gpt-image-1.5"));
        Assert.False(OpenAiImageModelHelper.IsGptImageModel("dall-e-3"));
    }
}

public sealed class PosterProductCutoutPromptBuilderTests
{
    [Fact]
    public void Build_includes_product_name_when_provided()
    {
        var prompt = PosterProductCutoutPromptBuilder.Build("YOGHURT SHARMAS 2KG");
        Assert.Contains("YOGHURT SHARMAS 2KG", prompt);
        Assert.Contains("transparent", prompt, StringComparison.OrdinalIgnoreCase);
    }
}

public sealed class PosterGenerationPromptBuilderTests
{
    [Fact]
    public void Build_includes_exact_prices_and_product_name()
    {
        var prompt = PosterGenerationPromptBuilder.Build(new Supermarket.Application.Posters.Models.PosterGenerationRequest
        {
            ProductName = "Parle-G Biscuits",
            OriginalPrice = 4.50m,
            SalePrice = 3.99m,
            OfferType = "special_offer",
            StoreName = "Ashok Bombay",
            StoreAddress = "123 Main St",
            ValidUntil = "26/06/2026",
            ShowDiscountPercent = true,
            DiscountPercent = 11,
        });

        Assert.Contains("Parle-G Biscuits", prompt);
        Assert.Contains("Ashok Bombay", prompt);
        Assert.Contains("Special Offer", prompt);
        Assert.Contains("-11%", prompt);
        Assert.Contains("Creative freedom applies to layout", prompt);
        Assert.Contains("$4.50", prompt);
        Assert.Contains("$3.99", prompt);
        Assert.Contains("4:5", prompt);
    }

    [Fact]
    public void Build_app_banner_omits_prices_and_keeps_discount()
    {
        var prompt = PosterGenerationPromptBuilder.Build(new Supermarket.Application.Posters.Models.PosterGenerationRequest
        {
            ProductName = "Parle-G Biscuits",
            OriginalPrice = 4.50m,
            SalePrice = 3.99m,
            OfferType = "special_offer",
            StoreName = "Ashok Bombay",
            ShowDiscountPercent = false,
            DiscountPercent = 11,
            Format = "app",
        });

        Assert.Contains("1:1", prompt);
        Assert.Contains("-11%", prompt);
        Assert.Contains("Do not print any price", prompt);
        Assert.Contains("Do not print any app name", prompt);
        Assert.DoesNotContain("InfiCart", prompt);
        Assert.DoesNotContain("$4.50", prompt);
        Assert.DoesNotContain("$3.99", prompt);
        Assert.DoesNotContain("Original / was price", prompt);
    }

    [Fact]
    public void Build_normalizes_mixed_case_product_name()
    {
        var prompt = PosterGenerationPromptBuilder.Build(new Supermarket.Application.Posters.Models.PosterGenerationRequest
        {
            ProductName = "HALDIRAM'S PANEER Onion PARATHA",
            OriginalPrice = 8.99m,
            OfferType = "weekly_offer",
            StoreName = "Ashok Bombay",
        });

        Assert.Contains("Haldiram's Paneer Onion Paratha", prompt);
        Assert.Contains("exact casing", prompt);
        Assert.DoesNotContain("use this exact casing): HALDIRAM'S PANEER Onion PARATHA", prompt);
    }

    [Fact]
    public void Build_uses_bogo_free_headline()
    {
        var prompt = PosterGenerationPromptBuilder.Build(new Supermarket.Application.Posters.Models.PosterGenerationRequest
        {
            ProductName = "Cola 1.25L",
            OriginalPrice = 3.00m,
            OfferType = "bogo_free",
            StoreName = "Local Mart",
        });

        Assert.Contains("Buy 1 Get 1 Free", prompt);
        Assert.Contains("bogo free", prompt);
    }

    [Fact]
    public void Build_uses_custom_message_as_headline()
    {
        var prompt = PosterGenerationPromptBuilder.Build(new Supermarket.Application.Posters.Models.PosterGenerationRequest
        {
            ProductName = "Rice 5kg",
            OriginalPrice = 12.00m,
            OfferType = "custom_message",
            CustomMessage = "Family pack weekend blowout!",
            StoreName = "Local Mart",
        });

        Assert.Contains("Family pack weekend blowout!", prompt);
    }

    [Fact]
    public void Build_custom_message_overrides_default_offer_headline()
    {
        var prompt = PosterGenerationPromptBuilder.Build(new Supermarket.Application.Posters.Models.PosterGenerationRequest
        {
            ProductName = "Bread",
            OriginalPrice = 4.00m,
            OfferType = "bogo_half",
            CustomMessage = "Second loaf 50% off this weekend",
            StoreName = "Local Mart",
        });

        Assert.Contains("Second loaf 50% off this weekend", prompt);
        Assert.DoesNotContain("Buy 1 Get 1 Half Price", prompt);
    }

    [Fact]
    public void Build_with_product_photo_asks_to_keep_packaging()
    {
        var prompt = PosterGenerationPromptBuilder.Build(
            new Supermarket.Application.Posters.Models.PosterGenerationRequest
            {
                ProductName = "Atta 10kg",
                OriginalPrice = 21.99m,
                SalePrice = 20.99m,
                OfferType = "special_offer",
                StoreName = "Ashok Bombay",
            },
            hasProductPhoto: true);

        Assert.Contains("product reference", prompt);
        Assert.Contains("same brand, pack style", prompt);
        Assert.Contains("lookalike", prompt);
        Assert.Contains("packaging colours", prompt);
        Assert.Contains("exactly as printed on the reference", prompt);
        Assert.Contains("Do not invent a logo", prompt);
        Assert.DoesNotContain("pixel-faithful", prompt);
    }

    [Theory]
    [InlineData("gpt-image-1", true)]
    [InlineData("gpt-image-1.5", true)]
    [InlineData("gpt-image-2", false)]
    [InlineData("gpt-image-2.6-sunburst", false)]
    [InlineData("dall-e-3", false)]
    public void Input_fidelity_only_sent_to_models_that_accept_it(string model, bool expected)
        => Assert.Equal(expected, OpenAiImageModelHelper.SupportsInputFidelity(model));

    [Theory]
    [InlineData("gpt-image-2", false)]
    [InlineData("gpt-image-2-2026-04-21", false)]
    [InlineData("gpt-image-2.6-sunburst", true)]
    [InlineData("gpt-image-2.6-flare", true)]
    [InlineData("dall-e-3", false)]
    public void Transparent_background_only_for_models_that_support_it(string model, bool expected)
        => Assert.Equal(expected, OpenAiImageModelHelper.SupportsTransparentBackground(model));
}
