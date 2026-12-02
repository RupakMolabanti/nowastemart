using Supermarket.Domain.Common;

namespace Supermarket.Domain.Entities;

/// <summary>Customer wants a push when imperfect-sale items become available.</summary>
public sealed class ImperfectSaleWatch : AuditableEntity
{
    public Guid CustomerId { get; set; }
    public User Customer { get; set; } = null!;
}
