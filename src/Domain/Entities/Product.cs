using NpgsqlTypes;
using Supermarket.Domain.Common;

namespace Supermarket.Domain.Entities;

public sealed class Product : AuditableEntity
{
    public Guid StoreId { get; set; }
    /// <summary>POS / Idealpos raw name — never overwrite with customer-facing cleanup.</summary>
    public required string Name { get; set; }
    /// <summary>Customer-facing title. Null means clients should fall back to cleaned Name.</summary>
    public string? DisplayName { get; set; }
    public string? Description { get; set; }
    public required string Category { get; set; }
    public string? Barcode { get; set; }
    public string? Sku { get; set; }
    public string? StockCode { get; set; }
    public decimal UnitPrice { get; set; }
    public string? ImageUrl { get; set; }
    public bool IsActive { get; set; } = true;

    public NpgsqlTsVector SearchVector { get; private set; } = null!;

    public Store Store { get; set; } = null!;
    public ICollection<InventoryItem> InventoryItems { get; set; } = [];
}