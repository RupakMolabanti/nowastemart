using Supermarket.Domain.Common;

namespace Supermarket.Domain.Entities;

/// <summary>Audit of owner restock receives — used for supplier cost comparison (not exported to POS).</summary>
public sealed class StockReceipt : AuditableEntity
{
    public Guid StoreId { get; set; }
    public Guid ProductId { get; set; }
    /// <summary>Null for history-only imports (supplier suggestions) that do not change on-hand stock.</summary>
    public Guid? InventoryItemId { get; set; }
    public string? SupplierName { get; set; }
    public string? InvoiceNumber { get; set; }
    public int Quantity { get; set; }
    public decimal UnitCostPrice { get; set; }
    public DateOnly ExpiryDate { get; set; }
    public DateTime ReceivedAtUtc { get; set; }

    public Store Store { get; set; } = null!;
    public Product Product { get; set; } = null!;
    public InventoryItem? InventoryItem { get; set; }
}
