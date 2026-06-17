using NpgsqlTypes;
using Supermarket.Domain.Common;

namespace Supermarket.Domain.Entities;

public sealed class Product : AuditableEntity
{
    public Guid StoreId { get; set; }
    public required string Name { get; set; }
    public string? Description { get; set; }
    public required string Category { get; set; }
    public string? Sku { get; set; }
    /// <summary>EAN/UPC from label or WooCommerce — used for USB scanner lookup.</summary>
    public string? Barcode { get; set; }
    public decimal UnitPrice { get; set; }
    public string? ImageUrl { get; set; }
    public bool IsActive { get; set; } = true;

    public NpgsqlTsVector SearchVector { get; private set; } = null!;

    public Store Store { get; set; } = null!;
    public ICollection<InventoryItem> InventoryItems { get; set; } = [];
}