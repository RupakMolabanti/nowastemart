using Supermarket.Domain.Common;

namespace Supermarket.Domain.Entities;

/// <summary>Supplier/distributor selectable when restocking a store.</summary>
public sealed class StoreSupplier : AuditableEntity
{
    public Guid StoreId { get; set; }
    public required string Name { get; set; }
    public bool IsActive { get; set; } = true;

    public Store Store { get; set; } = null!;
}
