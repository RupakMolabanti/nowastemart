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
