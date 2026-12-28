using Supermarket.Domain.Common;

namespace Supermarket.Domain.Entities;

/// <summary>
/// Remembers that a supplier's own product code maps to a catalog product,
/// so the next invoice from that supplier can match without relying on the name.
/// </summary>
public sealed class SupplierProductCode : AuditableEntity
{
    public Guid StoreId { get; set; }
    /// <summary>Supplier name, stored lowercase.</summary>
    public required string SupplierName { get; set; }
    /// <summary>Supplier's product code, stored trimmed.</summary>
    public required string SupplierCode { get; set; }
    public Guid ProductId { get; set; }

    public Store Store { get; set; } = null!;
    public Product Product { get; set; } = null!;
}
