using Supermarket.Domain.Common;
using Supermarket.Domain.Enums;

namespace Supermarket.Domain.Entities;

public sealed class PickupVisit : AuditableEntity
{
    public Guid CustomerId { get; set; }
    public User Customer { get; set; } = null!;

    public Guid StoreId { get; set; }
    public Store Store { get; set; } = null!;

    public DateTime PlannedPickupAtUtc { get; set; }
    public PickupVisitStatus Status { get; set; } = PickupVisitStatus.Scheduled;
    public DateTime SubmittedAtUtc { get; set; }
    public string? CustomerNotes { get; set; }

    public ICollection<PickupVisitItem> Items { get; set; } = [];
}
