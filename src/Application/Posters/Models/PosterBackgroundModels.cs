namespace Supermarket.Application.Posters.Models;

public sealed class PosterBackgroundRequest
{
    public string OfferType { get; set; } = "special_offer";
    public string PrimaryColor { get; set; } = "#1a2332";
    public string SecondaryColor { get; set; } = "#c9a962";
    public string? StoreName { get; set; }
    public bool Regenerate { get; set; }
}

public sealed class PosterBackgroundResponse
{
    public string? BackgroundUrl { get; set; }
    public bool Cached { get; set; }
    public bool AiEnabled { get; set; }
    public string? Message { get; set; }
}
