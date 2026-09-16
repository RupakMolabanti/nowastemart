using Supermarket.Domain.Common;

namespace Supermarket.Domain.Entities;

public sealed class CustomerWallet : AuditableEntity
{
    public Guid CustomerId { get; set; }
    public User Customer { get; set; } = null!;

    public Guid StoreId { get; set; }
    public Store Store { get; set; } = null!;

    public decimal Balance { get; set; }

    public ICollection<WalletLedgerEntry> Entries { get; set; } = [];
}