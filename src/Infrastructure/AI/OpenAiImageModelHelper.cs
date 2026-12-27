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

    /// <summary>gpt-image-1 and 1.5 accept input_fidelity; gpt-image-2 rejects it with a 400 (it always keeps input detail).</summary>
    public static bool SupportsInputFidelity(string? model)
    {
        var m = (model ?? "").Trim();
        return m.Equals("gpt-image-1", StringComparison.OrdinalIgnoreCase)
               || m.StartsWith("gpt-image-1.5", StringComparison.OrdinalIgnoreCase);
    }

    /// <summary>gpt-image-2 itself has no transparent background option; earlier and later gpt-image models do.</summary>
    public static bool SupportsTransparentBackground(string? model)
    {
        var m = (model ?? "").Trim();
        if (!IsGptImageModel(m))
            return false;
        return !(m.Equals("gpt-image-2", StringComparison.OrdinalIgnoreCase)
                 || m.StartsWith("gpt-image-2-", StringComparison.OrdinalIgnoreCase));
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
