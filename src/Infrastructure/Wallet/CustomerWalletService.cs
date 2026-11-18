using Microsoft.EntityFrameworkCore;
using Supermarket.Application.Auth.Interfaces;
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
    private readonly IStoreScopeService _storeScope;

    public CustomerWalletService(
        IApplicationDbContext db,
        ICurrentUser currentUser,
        IStoreScopeService storeScope)
    {
        _db = db;
        _currentUser = currentUser;
        _storeScope = storeScope;
    }

    public async Task<CustomerWalletDto> GetMineAsync(Guid? storeId = null, CancellationToken cancellationToken = default)
    {
        EnsureCustomer();
        var customerId = _currentUser.UserId;

        // Single projected query — no Include + no ledger. Clients only use balances.
        var storeBalances = await _db.CustomerWallets.AsNoTracking()
            .Where(w => w.CustomerId == customerId && w.Balance > 0)
            .OrderByDescending(w => w.Balance)
            .Select(w => new StoreWalletBalanceDto(w.StoreId, w.Store.Name, w.Balance))
            .ToListAsync(cancellationToken);

        if (storeId is Guid sid)
        {
            var wallet = storeBalances.FirstOrDefault(w => w.StoreId == sid);
            return new CustomerWalletDto(
                wallet?.Balance ?? 0m,
                sid,
                wallet?.StoreName,
                storeBalances,
                []);
        }

        var total = storeBalances.Sum(b => b.Balance);
        return new CustomerWalletDto(total, null, null, storeBalances, []);
    }

    public async Task<decimal> GetBalanceAsync(Guid customerId, Guid storeId, CancellationToken cancellationToken = default)
    {
        var wallet = await _db.CustomerWallets.AsNoTracking()
            .FirstOrDefaultAsync(w => w.CustomerId == customerId && w.StoreId == storeId, cancellationToken);
        return wallet?.Balance ?? 0m;
    }

    public async Task<decimal> DebitAsync(
        Guid customerId,
        Guid storeId,
        decimal amount,
        string reason,
        Guid? orderId,
        CancellationToken cancellationToken = default)
    {
        if (amount <= 0) return 0m;

        var wallet = await GetOrCreateTrackedAsync(customerId, storeId, cancellationToken);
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
        Guid storeId,
        decimal amount,
        string reason,
        Guid? orderId,
        CancellationToken cancellationToken = default)
    {
        if (amount <= 0) return;

        var wallet = await GetOrCreateTrackedAsync(customerId, storeId, cancellationToken);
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

    public async Task<IReadOnlyList<StoreCustomerCreditDto>> ListStoreCreditsAsync(
        Guid storeId,
        CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);

        var wallets = await _db.CustomerWallets.AsNoTracking()
            .Include(w => w.Customer)
            .Where(w => w.StoreId == storeId && w.Balance > 0)
            .OrderByDescending(w => w.Balance)
            .ToListAsync(cancellationToken);

        if (wallets.Count == 0)
            return [];

        var walletIds = wallets.Select(w => w.Id).ToList();
        var lastCredits = await _db.WalletLedgerEntries.AsNoTracking()
            .Where(e => walletIds.Contains(e.WalletId) && e.Type == WalletLedgerType.Credit)
            .GroupBy(e => e.WalletId)
            .Select(g => new { WalletId = g.Key, At = g.Max(x => x.CreatedAtUtc) })
            .ToDictionaryAsync(x => x.WalletId, x => x.At, cancellationToken);

        return wallets.Select(w => new StoreCustomerCreditDto(
            w.CustomerId,
            w.Customer.FullName,
            w.Customer.Email,
            w.Customer.PhoneNumber,
            w.Balance,
            lastCredits.GetValueOrDefault(w.Id))).ToList();
    }

    private async Task<CustomerWallet> GetOrCreateTrackedAsync(
        Guid customerId,
        Guid storeId,
        CancellationToken cancellationToken)
    {
        var wallet = await _db.CustomerWallets
            .FirstOrDefaultAsync(w => w.CustomerId == customerId && w.StoreId == storeId, cancellationToken);
        if (wallet is not null) return wallet;

        wallet = new CustomerWallet { CustomerId = customerId, StoreId = storeId, Balance = 0m };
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
