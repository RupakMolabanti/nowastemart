using Microsoft.EntityFrameworkCore;
using Supermarket.Application.Auth.Interfaces;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Application.Inventory.Interfaces;

namespace Supermarket.Infrastructure.Inventory.Invoices;

public sealed class InvoiceUsageService : IInvoiceUsageService
{
    private readonly IApplicationDbContext _db;
    private readonly IStoreScopeService _storeScope;

    public InvoiceUsageService(IApplicationDbContext db, IStoreScopeService storeScope)
    {
        _db = db;
        _storeScope = storeScope;
    }

    public async Task<InvoiceUsageStatus> GetUsageAsync(Guid storeId, CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);
        var store = await _db.Stores.FirstOrDefaultAsync(s => s.Id == storeId, cancellationToken)
            ?? throw new InvalidOperationException("Store not found.");

        EnsureCurrentPeriod(store, out var periodReset);
        if (periodReset)
            await _db.SaveChangesAsync(cancellationToken);

        return ToStatus(store);
    }

    public async Task EnsureAvailableAsync(Guid storeId, CancellationToken cancellationToken = default)
    {
        var usage = await GetUsageAsync(storeId, cancellationToken);
        if (usage.Remaining <= 0)
        {
            throw new InvalidOperationException(
                $"Invoice reading limit reached ({IInvoiceUsageService.MonthlyLimit} per month). " +
                "Try again next month.");
        }
    }

    public async Task<InvoiceUsageStatus> TryConsumeAsync(Guid storeId, CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);
        var store = await _db.Stores.FirstOrDefaultAsync(s => s.Id == storeId, cancellationToken)
            ?? throw new InvalidOperationException("Store not found.");

        EnsureCurrentPeriod(store, out _);

        if (store.InvoiceReadsUsedThisMonth >= IInvoiceUsageService.MonthlyLimit)
        {
            throw new InvalidOperationException(
                $"Invoice reading limit reached ({IInvoiceUsageService.MonthlyLimit} per month). " +
                "Try again next month.");
        }

        store.InvoiceReadsUsedThisMonth++;
        store.UpdatedAtUtc = DateTime.UtcNow;
        await _db.SaveChangesAsync(cancellationToken);
        return ToStatus(store);
    }

    private static void EnsureCurrentPeriod(Domain.Entities.Store store, out bool reset)
    {
        var current = CurrentYearMonthUtc();
        if (store.InvoiceReadsPeriodYearMonth == current)
        {
            reset = false;
            return;
        }

        store.InvoiceReadsPeriodYearMonth = current;
        store.InvoiceReadsUsedThisMonth = 0;
        store.UpdatedAtUtc = DateTime.UtcNow;
        reset = true;
    }

    private static int CurrentYearMonthUtc()
    {
        var now = DateTime.UtcNow;
        return (now.Year * 100) + now.Month;
    }

    private static InvoiceUsageStatus ToStatus(Domain.Entities.Store store)
    {
        var used = store.InvoiceReadsUsedThisMonth;
        var remaining = Math.Max(0, IInvoiceUsageService.MonthlyLimit - used);
        return new InvoiceUsageStatus(used, IInvoiceUsageService.MonthlyLimit, remaining, store.InvoiceReadsPeriodYearMonth);
    }
}