namespace Supermarket.Infrastructure.AI;

public static class PosterBackgroundPromptBuilder
{
    private const string SafetySuffix =
        "No text, no letters, no numbers, no logos, no watermarks, no product packaging, no bottles, no tins, no food items. " +
        "Portrait 9:16 grocery retail poster background only. " +
        "Keep the centre and lower-middle area relatively clear and uncluttered for a real product photo overlay.";

    public static string Build(string offerType, string primaryColor, string secondaryColor, string? storeName)
    {
        var storeHint = string.IsNullOrWhiteSpace(storeName) ? "" : $" Mood inspired by {storeName.Trim()} supermarket branding.";
        var palette = $"Primary colour {primaryColor}, accent colour {secondaryColor}.";

        var scene = offerType switch
        {
            "weekly_offer" =>
                "Premium weekly supermarket deal backdrop, modern aisle lighting, subtle depth, cool professional retail atmosphere.",
            "back_in_stock" =>
                "Fresh restock poster backdrop, clean natural grocery mood, soft green and warm highlights, welcoming retail scene.",
            "damaged_product" =>
                "Honest value supermarket backdrop, warm tones, subtle texture, trustworthy retail mood without looking damaged or messy.",
            "bogo_free" =>
                "Exciting buy-one-get-one-free supermarket backdrop, bold twin-value energy, celebratory retail promo atmosphere.",
            "bogo_half" =>
                "Buy-one-get-half-price supermarket backdrop, smart value double-deal mood, high-contrast promo lighting.",
            "custom_message" =>
                "Flexible supermarket promo backdrop, clean premium retail atmosphere matching a custom campaign headline.",
            _ =>
                "Bold special offer supermarket backdrop, dramatic spotlight lighting, premium retail promo atmosphere, dynamic but uncluttered.",
        };

        return $"{scene} {palette}{storeHint} {SafetySuffix}";
    }
}
