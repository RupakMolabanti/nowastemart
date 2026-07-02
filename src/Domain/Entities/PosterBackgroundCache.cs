using Supermarket.Domain.Common;

namespace Supermarket.Domain.Entities;

public sealed class PosterBackgroundCache : BaseEntity
{
    public required string CacheKey { get; set; }
    public required string OfferType { get; set; }
    public required string PrimaryColor { get; set; }
    public required string SecondaryColor { get; set; }
    public required string BackgroundUrl { get; set; }
    public string? PromptUsed { get; set; }
    public DateTime CreatedAtUtc { get; set; }
    public DateTime ExpiresAtUtc { get; set; }
}
