using Supermarket.Domain.Common;
using Supermarket.Domain.Enums;

namespace Supermarket.Domain.Entities;

public sealed class InventoryItem : AuditableEntity
{
    public Guid ProductId { get; set; }
    public int Quantity { get; set; }
    public int ReservedQuantity { get; set; }
    public DateOnly ExpiryDate { get; set; }
    public string? LotNumber { get; set; }
    public decimal DiscountPercent { get; set; }
    public decimal DiscountedUnitPrice { get; set; }
    public bool IsDamaged { get; set; }
    public string? DamageNotes { get; set; }
    public bool IsManualDiscountOverride { get; set; }
    public bool IsManualExpiryOverride { get; set; }
    public bool NeedsOwnerExpiry { get; set; }
    /// <summary>Stock qty at last WooCommerce sync; used to infer sales from decreases.</summary>
    public int? LastReportedStockQuantity { get; set; }
    /// <summary>Owner cost per unit for this inventory lot.</summary>
    public decimal UnitCostPrice { get; set; }
    public StockTaxType TaxType { get; set; } = StockTaxType.NotApplicable;

    public Product Product { get; set; } = null!;
}