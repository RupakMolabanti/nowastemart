using Microsoft.EntityFrameworkCore;
using Supermarket.Application.Auth.Interfaces;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Application.Posters.Interfaces;

namespace Supermarket.Infrastructure.Posters;

public sealed class PosterUsageService : IPosterUsageService
{
    private readonly IApplicationDbContext _db;
    private readonly IStoreScopeService _storeScope;

    public PosterUsageService(IApplicationDbContext db, IStoreScopeService storeScope)
    {
        _db = db;
        _storeScope = storeScope;
    }

    public async Task<PosterUsageStatus> GetUsageAsync(Guid storeId, CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);
        var store = await _db.Stores.FirstOrDefaultAsync(s => s.Id == storeId, cancellationToken)
            ?? throw new InvalidOperationException("Store not found.");

        EnsureCurrentPeriod(store, out var periodReset);
        if (periodReset)
            await _db.SaveChangesAsync(cancellationToken);

        return ToStatus(store);
    }

    public async Task<PosterUsageStatus> TryConsumeAsync(Guid storeId, CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);
        var store = await _db.Stores.FirstOrDefaultAsync(s => s.Id == storeId, cancellationToken)
            ?? throw new InvalidOperationException("Store not found.");

        EnsureCurrentPeriod(store, out _);

        if (store.PostersUsedThisMonth >= IPosterUsageService.MonthlyLimit)
        {
            throw new InvalidOperationException(
                $"Poster limit reached ({IPosterUsageService.MonthlyLimit} per month). " +
                "Try again next month.");
        }

        store.PostersUsedThisMonth++;
        store.UpdatedAtUtc = DateTime.UtcNow;
        await _db.SaveChangesAsync(cancellationToken);
        return ToStatus(store);
    }

    private static void EnsureCurrentPeriod(Domain.Entities.Store store, out bool reset)
    {
        var current = CurrentYearMonthUtc();
        if (store.PostersPeriodYearMonth == current)
        {
            reset = false;
            return;
        }

        store.PostersPeriodYearMonth = current;
        store.PostersUsedThisMonth = 0;
        store.UpdatedAtUtc = DateTime.UtcNow;
        reset = true;
    }

    private static int CurrentYearMonthUtc()
    {
        var now = DateTime.UtcNow;
        return (now.Year * 100) + now.Month;
    }

    private static PosterUsageStatus ToStatus(Domain.Entities.Store store)
    {
        var used = store.PostersUsedThisMonth;
        var remaining = Math.Max(0, IPosterUsageService.MonthlyLimit - used);
        return new PosterUsageStatus(used, IPosterUsageService.MonthlyLimit, remaining, store.PostersPeriodYearMonth);
    }
}