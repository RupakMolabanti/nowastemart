namespace Supermarket.Application.Wallet.Models;

public sealed record CustomerWalletDto(
    decimal Balance,
    IReadOnlyList<WalletLedgerEntryDto> RecentEntries);

public sealed record WalletLedgerEntryDto(
    Guid EntryId,
    string Type,
    decimal Amount,
    decimal BalanceAfter,
    string Reason,
    Guid? OrderId,
    DateTime CreatedAtUtc);