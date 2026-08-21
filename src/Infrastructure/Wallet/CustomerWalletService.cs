using Microsoft.EntityFrameworkCore;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Application.Wallet.Interfaces;
using Supermarket.Application.Wallet.Models;
using Supermarket.Domain.Entities;
using Supermarket.Domain.Enums;

namespace Supermarket.Infrastructure.Wallet;

public sealed class CustomerWalletService : ICustomerWalletService
{
    private readonly IApplicationDbContext _db;
    private readonly ICurrentUser _currentUser;

    public CustomerWalletService(IApplicationDbContext db, ICurrentUser currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    public async Task<CustomerWalletDto> GetMineAsync(CancellationToken cancellationToken = default)
    {
        EnsureCustomer();
        var wallet = await GetOrCreateAsync(_currentUser.UserId, cancellationToken);
        var entries = await _db.WalletLedgerEntries.AsNoTracking()
            .Where(e => e.WalletId == wallet.Id)
            .OrderByDescending(e => e.CreatedAtUtc)
            .Take(30)
            .Select(e => new WalletLedgerEntryDto(
                e.Id,
                e.Type.ToString(),
                e.Amount,
                e.BalanceAfter,
                e.Reason,
                e.OrderId,
                e.CreatedAtUtc))
            .ToListAsync(cancellationToken);

        return new CustomerWalletDto(wallet.Balance, entries);
    }

    public async Task<decimal> GetBalanceAsync(Guid customerId, CancellationToken cancellationToken = default)
    {
        var wallet = await _db.CustomerWallets.AsNoTracking()
            .FirstOrDefaultAsync(w => w.CustomerId == customerId, cancellationToken);
        return wallet?.Balance ?? 0m;
    }

    public async Task<decimal> DebitAsync(
        Guid customerId,
        decimal amount,
        string reason,
        Guid? orderId,
        CancellationToken cancellationToken = default)
    {
        if (amount <= 0) return 0m;

        var wallet = await GetOrCreateTrackedAsync(customerId, cancellationToken);
        var applied = Math.Min(wallet.Balance, Math.Round(amount, 2, MidpointRounding.AwayFromZero));
        if (applied <= 0) return 0m;

        wallet.Balance = Math.Round(wallet.Balance - applied, 2, MidpointRounding.AwayFromZero);
        _db.WalletLedgerEntries.Add(new WalletLedgerEntry
        {
            WalletId = wallet.Id,
            Type = WalletLedgerType.Debit,
            Amount = applied,
            BalanceAfter = wallet.Balance,
            Reason = Truncate(reason, 500),
            OrderId = orderId,
        });
        return applied;
    }

    public async Task CreditAsync(
        Guid customerId,
        decimal amount,
        string reason,
        Guid? orderId,
        CancellationToken cancellationToken = default)
    {
        if (amount <= 0) return;

        var wallet = await GetOrCreateTrackedAsync(customerId, cancellationToken);
        var credit = Math.Round(amount, 2, MidpointRounding.AwayFromZero);
        wallet.Balance = Math.Round(wallet.Balance + credit, 2, MidpointRounding.AwayFromZero);
        _db.WalletLedgerEntries.Add(new WalletLedgerEntry
        {
            WalletId = wallet.Id,
            Type = WalletLedgerType.Credit,
            Amount = credit,
            BalanceAfter = wallet.Balance,
            Reason = Truncate(reason, 500),
            OrderId = orderId,
        });
    }

    private async Task<CustomerWallet> GetOrCreateAsync(Guid customerId, CancellationToken cancellationToken)
    {
        var existing = await _db.CustomerWallets.AsNoTracking()
            .FirstOrDefaultAsync(w => w.CustomerId == customerId, cancellationToken);
        if (existing is not null) return existing;

        var created = await GetOrCreateTrackedAsync(customerId, cancellationToken);
        await _db.SaveChangesAsync(cancellationToken);
        return created;
    }

    private async Task<CustomerWallet> GetOrCreateTrackedAsync(Guid customerId, CancellationToken cancellationToken)
    {
        var wallet = await _db.CustomerWallets
            .FirstOrDefaultAsync(w => w.CustomerId == customerId, cancellationToken);
        if (wallet is not null) return wallet;

        wallet = new CustomerWallet { CustomerId = customerId, Balance = 0m };
        _db.CustomerWallets.Add(wallet);
        await _db.SaveChangesAsync(cancellationToken);
        return wallet;
    }

    private void EnsureCustomer()
    {
        if (_currentUser.UserId == Guid.Empty)
            throw new UnauthorizedAccessException("Sign in required.");
        if (_currentUser.Role is not UserRole.Customer and not UserRole.Admin)
            throw new UnauthorizedAccessException("Customer role required.");
    }

    private static string Truncate(string value, int max)
        => string.IsNullOrWhiteSpace(value) ? "" : (value.Length <= max ? value : value[..max]);
}