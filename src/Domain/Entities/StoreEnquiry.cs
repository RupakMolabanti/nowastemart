using Supermarket.Domain.Common;
using Supermarket.Domain.Enums;

namespace Supermarket.Domain.Entities;

public sealed class StoreEnquiry : AuditableEntity
{
    public Guid CustomerId { get; set; }
    public User Customer { get; set; } = null!;

    public Guid StoreId { get; set; }
    public Store Store { get; set; } = null!;

    public required string Subject { get; set; }
    public required string Message { get; set; }
    public EnquiryStatus Status { get; set; } = EnquiryStatus.Open;

    public string? OwnerReply { get; set; }
    public DateTime? RepliedAtUtc { get; set; }
    public DateTime? ClosedAtUtc { get; set; }
}
