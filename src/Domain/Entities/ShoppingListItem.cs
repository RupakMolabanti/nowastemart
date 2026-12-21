using Supermarket.Domain.Common;

namespace Supermarket.Domain.Entities;

public sealed class ShoppingListItem : AuditableEntity
{
    public Guid CustomerId { get; set; }
    public User Customer { get; set; } = null!;

    /// <summary>Customer-facing list text, such as "atta" or a chosen product name.</summary>
    public required string Name { get; set; }

    public Guid? ProductId { get; set; }
    public Product? Product { get; set; }

    public int Quantity { get; set; } = 1;
    public bool IsChecked { get; set; }
}
