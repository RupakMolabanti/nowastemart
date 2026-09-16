namespace Supermarket.Application.Wallet.Models;

public sealed record CustomerWalletDto(
    decimal Balance,
    Guid? StoreId,
    string? StoreName,
    IReadOnlyList<StoreWalletBalanceDto> StoreBalances,
    IReadOnlyList<WalletLedgerEntryDto> RecentEntries);

public sealed record StoreWalletBalanceDto(
    Guid StoreId,
    string StoreName,
    decimal Balance);

public sealed record WalletLedgerEntryDto(
    Guid EntryId,
    string Type,
    decimal Amount,
    decimal BalanceAfter,
    string Reason,
    Guid? OrderId,
    DateTime CreatedAtUtc);

public sealed record StoreCustomerCreditDto(
    Guid CustomerId,
    string CustomerFullName,
    string CustomerEmail,
    string? CustomerPhone,
    decimal Balance,
    DateTime? LastCreditAtUtc);
