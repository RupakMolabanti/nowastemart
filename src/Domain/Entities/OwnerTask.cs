using Supermarket.Domain.Common;

namespace Supermarket.Domain.Entities;

public sealed class OwnerTask : AuditableEntity
{
    public Guid StoreId { get; set; }
    public required string Title { get; set; }
    public string? Notes { get; set; }
    public DateOnly? DueDate { get; set; }
    public bool IsCompleted { get; set; }
    public DateTime? CompletedAtUtc { get; set; }
    public int SortOrder { get; set; }

    public Store Store { get; set; } = null!;
}
