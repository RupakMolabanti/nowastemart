using Supermarket.Domain.Common;

namespace Supermarket.Domain.Entities;

public sealed class WishlistItem : AuditableEntity
{
    public Guid CustomerId { get; set; }
    public User Customer { get; set; } = null!;

    public Guid ProductId { get; set; }
    public Product Product { get; set; } = null!;
}
