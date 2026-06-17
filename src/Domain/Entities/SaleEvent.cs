using Supermarket.Domain.Common;

namespace Supermarket.Domain.Entities;

public sealed class SaleEvent : AuditableEntity
{
    public Guid StoreId { get; set; }
    public Guid? ProductId { get; set; }
    /// <summary>POS/WC SKU when sale is recorded before catalog sync.</summary>
    public string? Sku { get; set; }
    /// <summary>Display name from POS/CSV export when product is not in catalog.</summary>
    public string? ProductName { get; set; }
    /// <summary>Category from POS/CSV export when product is not in catalog.</summary>
    public string? CategoryName { get; set; }
    public int Quantity { get; set; }
    public decimal UnitPrice { get; set; }
    public DateTime SoldAtUtc { get; set; }
    public string Source { get; set; } = "manual";
    /// <summary>Idempotency key, e.g. wc:{orderId}:{lineItemId}</summary>
    public string? ExternalRef { get; set; }

    public Store Store { get; set; } = null!;
    public Product? Product { get; set; }
}