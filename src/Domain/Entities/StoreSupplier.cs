using Supermarket.Domain.Common;

namespace Supermarket.Domain.Entities;

/// <summary>Supplier/distributor selectable when restocking a store.</summary>
public sealed class StoreSupplier : AuditableEntity
{
    public Guid StoreId { get; set; }
    public required string Name { get; set; }
    public bool IsActive { get; set; } = true;

    /// <summary>
    /// Owner rules for AI invoice reading (e.g. qty = cartons, pack size in name).
    /// Null/empty = use the platform default conversion instructions.
    /// </summary>
    public string? InvoiceReadPrompt { get; set; }

    public Store Store { get; set; } = null!;
}
