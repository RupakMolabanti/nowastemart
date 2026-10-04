namespace Supermarket.Infrastructure.AI;

public static class PosterProductEnhancePromptBuilder
{
    public static string Build(string? productName)
    {
        var nameHint = string.IsNullOrWhiteSpace(productName)
            ? "this grocery product"
            : $"\"{productName.Trim()}\"";

        return
            $"Create a clean, high-quality retail product hero shot of {nameHint} for a supermarket promo poster. " +
            "Use the attached photo as the reference for brand, pack shape, colours, and label design — a shopper must recognise it as the same product. " +
            "Enhance clarity: sharper detail, better lighting, richer colour, remove blur, noise, watermarks, store overlays, and empty white margins. " +
            "Do NOT invent a different packaging design or swap to another SKU/lookalike. " +
            "A polished web-style product photo of this same pack is ideal. " +
            "Plain soft studio background (white or light grey), product centred, no props, no price tags, no extra products, no text overlays.";
    }
}