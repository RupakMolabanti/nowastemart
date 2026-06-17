using Supermarket.Domain.Common;

namespace Supermarket.Domain.Entities;

public sealed class PickupVisitItem : AuditableEntity
{
    public Guid PickupVisitId { get; set; }
    public PickupVisit PickupVisit { get; set; } = null!;

    public Guid ProductId { get; set; }
    public required string ProductName { get; set; }
    public int Quantity { get; set; }
}
