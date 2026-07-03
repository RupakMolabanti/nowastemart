using Microsoft.EntityFrameworkCore;
using Supermarket.Application.Auth.Interfaces;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Application.Customer.Models;
using Supermarket.Application.PickupVisits.Interfaces;
using Supermarket.Domain.Enums;
using Supermarket.Infrastructure.Orders;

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

        var activeStatuses = new[]
        {
            OrderStatus.Placed,
            OrderStatus.Confirmed,
            OrderStatus.Processing,
            OrderStatus.ReadyForPickup
        };

        var orders = await _db.Orders.AsNoTracking()
            .Include(o => o.Items).ThenInclude(i => i.Product)
            .Include(o => o.Customer)
            .Where(o => o.StoreId == storeId &&
                        o.FulfillmentType == FulfillmentType.StorePickup &&
                        activeStatuses.Contains(o.Status))
            .OrderBy(o => o.PlannedPickupAtUtc)
            .ToListAsync(cancellationToken);

        var fromOrders = orders.Select(o =>
        {
            var dto = OrderService.ToCustomerDto(o, store.Name);
            var status = o.Status switch
            {
                OrderStatus.Cancelled => PickupVisitStatus.Cancelled,
                OrderStatus.Delivered => PickupVisitStatus.Completed,
                _ => PickupVisitStatus.Scheduled
            };

            return new PickupVisitDto(
                o.Id,
                o.StoreId,
                store.Name,
                o.PlannedPickupAtUtc ?? o.PlacedAtUtc ?? o.CreatedAtUtc,
                status,
                o.PlacedAtUtc ?? o.CreatedAtUtc,
                dto.Items.Select(i => new PickupVisitItemDto(i.ProductId, i.ProductName, i.Quantity)).ToList(),
                o.Customer.FullName,
                o.Customer.Email,
                o.Customer.PhoneNumber);
        }).ToList();

        if (fromOrders.Count > 0)
            return fromOrders;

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
