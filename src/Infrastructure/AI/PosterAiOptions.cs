namespace Supermarket.Infrastructure.AI;

public sealed class PosterAiOptions
{
    public const string SectionName = "PosterAi";

    public bool Enabled { get; set; } = true;
    public string ImageModel { get; set; } = "gpt-image-2";
    public string ImageSize { get; set; } = "1024x1536";
    public string ImageQuality { get; set; } = "medium";
    public bool CutoutEnabled { get; set; } = true;
    public string CutoutModel { get; set; } = "gpt-image-1.5";
    public string CutoutQuality { get; set; } = "medium";
    public int CacheHours { get; set; } = 168;
    public string PromptVersion { get; set; } = "v5-enhance-composite";
}
