namespace Supermarket.Application.Posters.Models;

public sealed class PosterGenerationRequest
{
    public string ProductName { get; set; } = "";
    public decimal OriginalPrice { get; set; }
    public decimal? SalePrice { get; set; }
    public string OfferType { get; set; } = "special_offer";
    public string StoreName { get; set; } = "";
    public string? StoreAddress { get; set; }
    public string? ValidUntil { get; set; }
    public string? IssueDescription { get; set; }
    /// <summary>Owner-written offer headline. Used when OfferType is custom_message, or to override the default headline.</summary>
    public string? CustomMessage { get; set; }
    public bool ShowDiscountPercent { get; set; }
    public int? DiscountPercent { get; set; }
    public bool Regenerate { get; set; }
    /// <summary>social = 4:5 poster with prices. app = 1:1 banner poster with no prices.</summary>
    public string Format { get; set; } = "social";
}

public sealed class PosterGenerationResponse
{
    public string? ImageBase64 { get; set; }
    public bool AiEnabled { get; set; }
    public string? Message { get; set; }
    public Guid? GeneratedPosterId { get; set; }
    public string Format { get; set; } = "social";
}
