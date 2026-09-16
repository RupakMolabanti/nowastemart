using Supermarket.Domain.Common;
using Supermarket.Domain.Enums;

namespace Supermarket.Domain.Entities;

public sealed class OrderReturnRequest : AuditableEntity
{
    public Guid OrderId { get; set; }
    public Order Order { get; set; } = null!;

    public Guid StoreId { get; set; }
    public Store Store { get; set; } = null!;

    public Guid CustomerId { get; set; }
    public User Customer { get; set; } = null!;

    public required string Reason { get; set; }
    public required string ImageUrl { get; set; }

    /// <summary>Preferred refund destination when payment was online/card. COD always credits wallet on approve.</summary>
    public bool RefundToWallet { get; set; } = true;

    public ReturnRequestStatus Status { get; set; } = ReturnRequestStatus.Pending;

    public string? ReviewerNotes { get; set; }
    public DateTime? ReviewedAtUtc { get; set; }
}
