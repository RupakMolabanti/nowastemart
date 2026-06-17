using Supermarket.Domain.Common;

namespace Supermarket.Domain.Entities;

public sealed class Cart : AuditableEntity
{
    public Guid CustomerId { get; set; }
    public User Customer { get; set; } = null!;

    public Guid StoreId { get; set; }
    public Store Store { get; set; } = null!;

    public bool IsActive { get; set; } = true;

    public ICollection<CartItem> Items { get; set; } = [];
}
