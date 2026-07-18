namespace Supermarket.Infrastructure.AI;

internal static class OpenAiImageModelHelper
{
    public static bool IsGptImageModel(string? model)
        => !string.IsNullOrWhiteSpace(model)
           && model.Trim().StartsWith("gpt-image", StringComparison.OrdinalIgnoreCase);

    public static bool IsDalleModel(string? model)
        => !string.IsNullOrWhiteSpace(model)
           && model.Trim().StartsWith("dall-e", StringComparison.OrdinalIgnoreCase);

    public static string NormalizeGenerationQuality(string? model, string? quality)
    {
        var raw = (quality ?? "medium").Trim().ToLowerInvariant();
        if (IsGptImageModel(model))
        {
            return raw switch
            {
                "standard" or "medium" => "medium",
                "hd" or "high" => "high",
                "low" => "low",
                "auto" => "auto",
                _ => "medium"
            };
        }

        return raw switch
        {
            "hd" or "high" => "hd",
            "standard" or "medium" or "low" => "standard",
            _ => "standard"
        };
    }

    public static string NormalizeEditQuality(string? model, string? quality)
        => NormalizeGenerationQuality(model, quality);

    public static string NormalizeGenerationSize(string? model, string? size)
    {
        var raw = (size ?? "1024x1536").Trim().ToLowerInvariant();
        if (IsGptImageModel(model) && raw == "1024x1792")
            return "1024x1536";

        return raw;
    }
}
