using NpgsqlTypes;
using Supermarket.Domain.Common;

namespace Supermarket.Domain.Entities;

public sealed class Product : AuditableEntity
{
    public Guid StoreId { get; set; }
    public required string Name { get; set; }
    public string? Description { get; set; }
    public required string Category { get; set; }
    /// <summary>EAN/UPC — primary product identifier for scanning and catalog lookup.</summary>
    public string? Barcode { get; set; }
    /// <summary>Optional internal code; auto-filled from barcode when absent. Used for legacy POS/WooCommerce.</summary>
    public string? Sku { get; set; }
    /// <summary>Idealpos / POS stock code (short internal code). Distinct from barcode and WooCommerce SKU.</summary>
    public string? StockCode { get; set; }
    public decimal UnitPrice { get; set; }
    public string? ImageUrl { get; set; }
    public bool IsActive { get; set; } = true;

    public NpgsqlTsVector SearchVector { get; private set; } = null!;

    public Store Store { get; set; } = null!;
    public ICollection<InventoryItem> InventoryItems { get; set; } = [];
}