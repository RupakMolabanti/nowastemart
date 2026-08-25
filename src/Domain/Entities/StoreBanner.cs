using Supermarket.Domain.Common;

namespace Supermarket.Domain.Entities;

public sealed class StoreBanner : AuditableEntity
{
    public Guid StoreId { get; set; }
    public Store Store { get; set; } = null!;

    public required string ImageUrl { get; set; }
    public string? Title { get; set; }
    public int SortOrder { get; set; }
    public bool IsActive { get; set; } = true;

    /// <summary>Reserved for paid promotion later. Free while null/false.</summary>
    public bool IsPaidPromotion { get; set; }

    public ICollection<StoreBannerProduct> Products { get; set; } = new List<StoreBannerProduct>();
}