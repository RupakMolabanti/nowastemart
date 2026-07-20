using Supermarket.Domain.Common;

namespace Supermarket.Domain.Entities;

/// <summary>Customer wants a push when this store product is back in stock.</summary>
public sealed class StockWatch : AuditableEntity
{
    public Guid CustomerId { get; set; }
    public User Customer { get; set; } = null!;

    public Guid ProductId { get; set; }
    public Product Product { get; set; } = null!;
}
