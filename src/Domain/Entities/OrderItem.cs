using Supermarket.Domain.Common;

namespace Supermarket.Domain.Entities;

public sealed class OrderItem : AuditableEntity
{
    public Guid OrderId { get; set; }
    public Order Order { get; set; } = null!;

    public Guid ProductId { get; set; }
    public Product Product { get; set; } = null!;

    public Guid? InventoryItemId { get; set; }
    public InventoryItem? InventoryItem { get; set; }

    public int Quantity { get; set; }

    public decimal UnitPrice { get; set; }
    public decimal DiscountPercent { get; set; }
    public decimal DiscountedUnitPrice { get; set; }

    public bool IsDamaged { get; set; }
    public DateOnly? ExpiryDate { get; set; }
    public string? DamageNotes { get; set; }
}
