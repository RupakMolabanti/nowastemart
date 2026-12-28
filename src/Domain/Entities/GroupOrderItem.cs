using Supermarket.Domain.Common;

namespace Supermarket.Domain.Entities;

public sealed class GroupOrderItem : AuditableEntity
{
    public Guid GroupOrderId { get; set; }
    public GroupOrder GroupOrder { get; set; } = null!;

    public Guid ProductId { get; set; }
    public Product Product { get; set; } = null!;

    public Guid AddedByUserId { get; set; }
    public User AddedBy { get; set; } = null!;

    public int Quantity { get; set; }
}
