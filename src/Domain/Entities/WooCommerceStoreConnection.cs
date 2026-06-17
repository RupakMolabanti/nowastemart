using Supermarket.Domain.Common;

namespace Supermarket.Domain.Entities;

public sealed class WooCommerceStoreConnection : AuditableEntity
{
    public Guid StoreId { get; set; }
    public required string SiteUrl { get; set; }
    public required string ConsumerKey { get; set; }
    public required string ConsumerSecret { get; set; }
    public string ExpiryMetaKey { get; set; } = "expiry_date";
    public bool IsActive { get; set; } = true;
    public DateTime? LastCatalogSyncUtc { get; set; }
    public string? LastSyncError { get; set; }
    public int LastProductsSynced { get; set; }
    public DateTime? LastOrderSyncUtc { get; set; }
    public int LastOrdersSynced { get; set; }
    public int LastSalesImported { get; set; }
    public string? LastOrderSyncError { get; set; }
    /// <summary>While set and in the future, catalog/order sync from WooCommerce is skipped (e.g. after POS restock).</summary>
    public DateTime? SyncPausedUntilUtc { get; set; }

    public Store Store { get; set; } = null!;
}
