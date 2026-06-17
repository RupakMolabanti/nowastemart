using Supermarket.Domain.Common;

namespace Supermarket.Domain.Entities;

public sealed class PosSyncLog : AuditableEntity
{
    public Guid StoreId { get; set; }
    public string Source { get; set; } = "csv";
    public int ImportedProducts { get; set; }
    public int ImportedInventoryRows { get; set; }
    public int ImportedSalesRows { get; set; }
    public string Status { get; set; } = "Success";
    public string? Notes { get; set; }

    public Store Store { get; set; } = null!;
}