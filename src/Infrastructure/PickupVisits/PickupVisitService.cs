using Microsoft.EntityFrameworkCore;
using Supermarket.Application.Auth.Interfaces;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Application.Customer.Models;
using Supermarket.Application.PickupVisits.Interfaces;
using Supermarket.Domain.Enums;

namespace Supermarket.Infrastructure.PickupVisits;

public sealed class PickupVisitService : IPickupVisitService
{
    private readonly IApplicationDbContext _db;
    private readonly IStoreScopeService _storeScope;

    public PickupVisitService(IApplicationDbContext db, IStoreScopeService storeScope)
    {
        _db = db;
        _storeScope = storeScope;
    }

    public async Task<IReadOnlyList<PickupVisitDto>> ListForStoreAsync(
        Guid storeId,
        CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);

        var store = await _db.Stores.AsNoTracking()
            .FirstOrDefaultAsync(s => s.Id == storeId, cancellationToken)
            ?? throw new InvalidOperationException("Store not found.");

        var visits = await _db.PickupVisits.AsNoTracking()
            .Include(v => v.Items)
            .Include(v => v.Customer)
            .Where(v => v.StoreId == storeId && v.Status == PickupVisitStatus.Scheduled)
            .OrderBy(v => v.PlannedPickupAtUtc)
            .ToListAsync(cancellationToken);

        return visits.Select(v => ToDto(v, store.Name, includeCustomer: true)).ToList();
    }

    internal static PickupVisitDto ToDto(
        Domain.Entities.PickupVisit visit,
        string storeName,
        bool includeCustomer)
    {
        var items = visit.Items
            .Select(i => new PickupVisitItemDto(i.ProductId, i.ProductName, i.Quantity))
            .ToList();

        return new PickupVisitDto(
            visit.Id,
            visit.StoreId,
            storeName,
            visit.PlannedPickupAtUtc,
            visit.Status,
            visit.SubmittedAtUtc,
            items,
            includeCustomer ? visit.Customer.FullName : null,
            includeCustomer ? visit.Customer.Email : null,
            includeCustomer ? visit.Customer.PhoneNumber : null);
    }
}
