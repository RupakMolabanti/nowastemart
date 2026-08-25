namespace Supermarket.Domain.Entities;

/// <summary>Products promoted by a store banner (many per banner).</summary>
public sealed class StoreBannerProduct
{
    public Guid BannerId { get; set; }
    public StoreBanner Banner { get; set; } = null!;

    public Guid ProductId { get; set; }
    public Product Product { get; set; } = null!;

    public int SortOrder { get; set; }
}