namespace Supermarket.Domain.Entities;

/// <summary>Copy of a banner taken off the customer app when the 1:1 banner rule started.</summary>
public sealed class StoreBannerArchive
{
    public Guid Id { get; set; }
    public Guid BannerId { get; set; }
    public Guid StoreId { get; set; }
    public required string ImageUrl { get; set; }
    public string? Title { get; set; }
    public int SortOrder { get; set; }
    public bool IsActive { get; set; }
    public string? ProductIdsJson { get; set; }
    public DateTime BannerCreatedAtUtc { get; set; }
    public DateTime ArchivedAtUtc { get; set; }
}
