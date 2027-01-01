using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Supermarket.Application.Common;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Application.Customer;
using Supermarket.Application.Notifications.Interfaces;
using Supermarket.Domain.Enums;
using Supermarket.Infrastructure.Inventory;

namespace Supermarket.Infrastructure.Notifications;

public sealed class CustomerDealReminderService : ICustomerDealReminderService
{
    private readonly IApplicationDbContext _db;
    private readonly ICurrentUser _currentUser;
    private readonly ICustomerPushService _push;
    private readonly ILogger<CustomerDealReminderService> _logger;

    public CustomerDealReminderService(
        IApplicationDbContext db,
        ICurrentUser currentUser,
        ICustomerPushService push,
        ILogger<CustomerDealReminderService> logger)
    {
        _db = db;
        _currentUser = currentUser;
        _push = push;
        _logger = logger;
    }

    public Task<int> SendMorningAsync(CancellationToken cancellationToken = default) =>
        SendSlotAsync(DealReminderSlot.Morning, DateTime.UtcNow, cancellationToken);

    public Task<int> SendAfternoonAsync(CancellationToken cancellationToken = default) =>
        SendSlotAsync(DealReminderSlot.Afternoon, DateTime.UtcNow, cancellationToken);

    public Task<int> SendEveningAsync(CancellationToken cancellationToken = default) =>
        SendSlotAsync(DealReminderSlot.Evening, DateTime.UtcNow, cancellationToken);

    public async Task SetEnabledAsync(bool enabled, CancellationToken cancellationToken = default)
    {
        if (_currentUser.Role != UserRole.Customer)
            throw new UnauthorizedAccessException("Customer access required.");

        var user = await _db.Users.FirstOrDefaultAsync(
            u => u.Id == _currentUser.UserId && u.IsActive,
            cancellationToken) ?? throw new InvalidOperationException("Account not found.");

        user.DealRemindersEnabled = enabled;
        await _db.SaveChangesAsync(cancellationToken);
    }

    internal async Task<int> SendSlotAsync(
        DealReminderSlot slot,
        DateTime utcNow,
        CancellationToken cancellationToken)
    {
        var localNow = TimeZoneInfo.ConvertTimeFromUtc(
            DateTime.SpecifyKind(utcNow, DateTimeKind.Utc),
            AustraliaEasternTime.Zone);
        if (localNow.Hour < 8 || localNow.Hour >= 21)
            return 0;

        var localDate = DateOnly.FromDateTime(localNow);
        var deals = await LoadDealsAsync(cancellationToken);

        var customerIds = await _db.CustomerDeviceTokens.AsNoTracking()
            .Select(t => t.CustomerId)
            .Distinct()
            .ToListAsync(cancellationToken);
        if (customerIds.Count == 0)
            return 0;

        var customers = await _db.Users
            .Where(u =>
                customerIds.Contains(u.Id) &&
                u.IsActive &&
                u.Role == UserRole.Customer &&
                u.DealRemindersEnabled)
            .ToListAsync(cancellationToken);

        var sent = 0;
        foreach (var customer in customers)
        {
            cancellationToken.ThrowIfCancellationRequested();
            if (AlreadySent(customer, slot, localDate))
                continue;

            var copy = await BuildCopyAsync(customer, slot, localDate, deals, cancellationToken);
            if (copy is null)
                continue;

            try
            {
                await _push.NotifyCustomerAsync(
                    customer.Id,
                    copy.Value.Title,
                    copy.Value.Message,
                    cancellationToken,
                    NotificationType.SalesCampaign,
                    "deals");
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Deal reminder failed for customer {CustomerId}.", customer.Id);
                continue;
            }

            MarkSent(customer, slot, localDate, copy.Value.ProductId);
            await _db.SaveChangesAsync(cancellationToken);
            sent++;
        }

        return sent;
    }

    private async Task<(string Title, string Message, Guid? ProductId)?> BuildCopyAsync(
        Domain.Entities.User customer,
        DealReminderSlot slot,
        DateOnly localDate,
        IReadOnlyList<DealPick> deals,
        CancellationToken cancellationToken)
    {
        if (slot == DealReminderSlot.Afternoon)
        {
            var cart = await LoadCartAsync(customer.Id, cancellationToken);
            if (cart is not null)
            {
                var copy = CustomerDealReminderCopy.ForCart(customer.Id, localDate, cart.Value.Name, cart.Value.Count);
                return (copy.Title, copy.Message, null);
            }
        }
        else if (slot == DealReminderSlot.Evening)
        {
            var listName = await LoadListNameAsync(customer.Id, cancellationToken);
            if (listName is not null)
            {
                var copy = CustomerDealReminderCopy.ForList(customer.Id, localDate, listName);
                return (copy.Title, copy.Message, null);
            }
        }

        var deal = PickDeal(deals, customer.Id, localDate, slot, customer.DealReminderMorningProductId);
        if (deal is null)
            return null;

        var dealCopy = CustomerDealReminderCopy.ForDeal(
            customer.Id,
            localDate,
            slot,
            deal.Name,
            deal.Price,
            deal.DiscountPercent);
        return (dealCopy.Title, dealCopy.Message, deal.ProductId);
    }

    private async Task<List<DealPick>> LoadDealsAsync(CancellationToken cancellationToken)
    {
        var rows = await _db.Inventory.AsNoTracking()
            .Where(i =>
                i.Product.IsActive &&
                i.Product.Store.IsActive &&
                !i.IsDamaged &&
                i.Quantity > i.ReservedQuantity &&
                i.DiscountPercent > 0)
            .Select(i => new
            {
                i.ProductId,
                i.Product.Name,
                i.Product.DisplayName,
                i.Product.UnitPrice,
                i.DiscountPercent,
                i.DiscountedUnitPrice
            })
            .ToListAsync(cancellationToken);

        return rows
            .GroupBy(r => r.ProductId)
            .Select(g =>
            {
                var best = g.OrderByDescending(x => x.DiscountPercent).First();
                var price = best.DiscountedUnitPrice > 0 && best.DiscountedUnitPrice < best.UnitPrice
                    ? best.DiscountedUnitPrice
                    : best.UnitPrice;
                return new DealPick(
                    best.ProductId,
                    ProductDisplayNameCleaner.ForCustomer(best.DisplayName, best.Name),
                    CustomerItemMarkup.Apply(price),
                    best.DiscountPercent);
            })
            .OrderByDescending(d => d.DiscountPercent)
            .Take(40)
            .ToList();
    }

    private async Task<(string Name, int Count)?> LoadCartAsync(Guid customerId, CancellationToken cancellationToken)
    {
        var items = await _db.CartItems.AsNoTracking()
            .Where(i => i.Cart.CustomerId == customerId && i.Cart.IsActive && i.Quantity > 0)
            .Select(i => new
            {
                i.Quantity,
                i.Product.Name,
                i.Product.DisplayName,
                i.Cart.UpdatedAtUtc,
                i.Cart.CreatedAtUtc
            })
            .ToListAsync(cancellationToken);

        if (items.Count == 0)
            return null;

        var latest = items
            .OrderByDescending(i => i.UpdatedAtUtc ?? i.CreatedAtUtc)
            .First();
        var count = items.Sum(i => i.Quantity);
        return (ProductDisplayNameCleaner.ForCustomer(latest.DisplayName, latest.Name), count);
    }

    private async Task<string?> LoadListNameAsync(Guid customerId, CancellationToken cancellationToken)
    {
        var item = await _db.ShoppingListItems.AsNoTracking()
            .Where(i => i.CustomerId == customerId && !i.IsChecked)
            .OrderBy(i => i.CreatedAtUtc)
            .Select(i => i.Name)
            .FirstOrDefaultAsync(cancellationToken);

        return string.IsNullOrWhiteSpace(item) ? null : item.Trim();
    }

    private static DealPick? PickDeal(
        IReadOnlyList<DealPick> deals,
        Guid customerId,
        DateOnly localDate,
        DealReminderSlot slot,
        Guid? avoidProductId)
    {
        if (deals.Count == 0)
            return null;

        var pool = avoidProductId is Guid avoid && slot == DealReminderSlot.Evening
            ? deals.Where(d => d.ProductId != avoid).ToList()
            : deals.ToList();
        if (pool.Count == 0)
            pool = deals.ToList();

        var hash = HashCode.Combine(customerId, localDate.DayNumber, (int)slot);
        var index = Math.Abs(hash == int.MinValue ? 0 : hash) % pool.Count;
        return pool[index];
    }

    private static bool AlreadySent(Domain.Entities.User customer, DealReminderSlot slot, DateOnly localDate) =>
        slot switch
        {
            DealReminderSlot.Morning => customer.DealReminderMorningSentOn == localDate,
            DealReminderSlot.Afternoon => customer.DealReminderAfternoonSentOn == localDate,
            _ => customer.DealReminderEveningSentOn == localDate
        };

    private static void MarkSent(Domain.Entities.User customer, DealReminderSlot slot, DateOnly localDate, Guid? productId)
    {
        switch (slot)
        {
            case DealReminderSlot.Morning:
                customer.DealReminderMorningSentOn = localDate;
                customer.DealReminderMorningProductId = productId;
                break;
            case DealReminderSlot.Afternoon:
                customer.DealReminderAfternoonSentOn = localDate;
                break;
            default:
                customer.DealReminderEveningSentOn = localDate;
                break;
        }
    }

    private sealed record DealPick(Guid ProductId, string Name, decimal Price, decimal DiscountPercent);
}
