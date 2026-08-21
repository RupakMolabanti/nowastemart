using Supermarket.Domain.Common;
using Supermarket.Domain.Enums;

namespace Supermarket.Domain.Entities;

public sealed class WalletLedgerEntry : AuditableEntity
{
    public Guid WalletId { get; set; }
    public CustomerWallet Wallet { get; set; } = null!;

    public WalletLedgerType Type { get; set; }
    public decimal Amount { get; set; }
    public decimal BalanceAfter { get; set; }

    public string Reason { get; set; } = "";
    public Guid? OrderId { get; set; }
}