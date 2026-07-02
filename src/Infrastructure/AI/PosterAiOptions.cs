namespace Supermarket.Infrastructure.AI;

public sealed class PosterAiOptions
{
    public const string SectionName = "PosterAi";

    public bool Enabled { get; set; } = true;
    public string ImageModel { get; set; } = "dall-e-3";
    public string ImageSize { get; set; } = "1024x1792";
    public string ImageQuality { get; set; } = "standard";
    public int CacheHours { get; set; } = 168;
    public string PromptVersion { get; set; } = "v1";
}
