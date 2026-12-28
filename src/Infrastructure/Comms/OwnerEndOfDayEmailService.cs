using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Supermarket.Application.Comms.Interfaces;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Domain.Enums;
using Supermarket.Infrastructure.Inventory;

namespace Supermarket.Infrastructure.Comms;

public sealed class OwnerEndOfDayEmailService : IOwnerEndOfDayEmailService
{
    private readonly IApplicationDbContext _db;
    private readonly IEmailSender _emailSender;
    private readonly ILogger<OwnerEndOfDayEmailService> _logger;

    public OwnerEndOfDayEmailService(
        IApplicationDbContext db,
        IEmailSender emailSender,
        ILogger<OwnerEndOfDayEmailService> logger)
    {
        _db = db;
        _emailSender = emailSender;
        _logger = logger;
    }

    public async Task<int> SendDueEmailsAsync(DateTime? utcNow = null, CancellationToken cancellationToken = default)
    {
        var now = utcNow ?? DateTime.UtcNow;
        var stores = await _db.Stores
            .Where(s => s.IsActive)
            .ToListAsync(cancellationToken);

        var sent = 0;
        var failed = 0;

        foreach (var store in stores)
        {
            cancellationToken.ThrowIfCancellationRequested();

            var zone = ResolveZone(store.TimeZoneId);
            var localNow = TimeZoneInfo.ConvertTimeFromUtc(DateTime.SpecifyKind(now, DateTimeKind.Utc), zone);
            var localDate = DateOnly.FromDateTime(localNow);
            if (store.EndOfDayEmailSentOn == localDate)
                continue;

            var ownerEmail = await _db.Users.AsNoTracking()
                .Where(u => u.Id == store.OwnerId && u.IsActive)
                .Select(u => u.Email)
                .FirstOrDefaultAsync(cancellationToken);

            if (string.IsNullOrWhiteSpace(ownerEmail))
            {
                _logger.LogWarning("End-of-day email skipped for store {StoreId}: owner email is missing.", store.Id);
                continue;
            }

            var dayStartUtc = LocalMidnightUtc(localDate, zone);
            var completed = await LoadCompletedOrdersAsync(store.Id, dayStartUtc, now, cancellationToken);
            var stock = await LoadStockReceivedAsync(store.Id, dayStartUtc, now, cancellationToken);
            var attention = await LoadAttentionAsync(store.Id, localDate, cancellationToken);

            var subject = OwnerEndOfDayEmail.BuildSubject(store.Name, localDate);
            var body = OwnerEndOfDayEmail.BuildBody(store.Name, localDate, completed, stock, attention);

            bool delivered;
            try
            {
                delivered = await _emailSender.SendAsync(ownerEmail, subject, body, cancellationToken);
            }
            catch (Exception ex)
            {
                failed++;
                _logger.LogWarning(ex, "End-of-day email failed for store {StoreId}.", store.Id);
                continue;
            }

            if (!delivered)
            {
                failed++;
                _logger.LogWarning("End-of-day email was not sent for store {StoreId}. Mail is not configured.", store.Id);
                continue;
            }

            store.EndOfDayEmailSentOn = localDate;
            await _db.SaveChangesAsync(cancellationToken);
            sent++;
            _logger.LogInformation("End-of-day email sent for store {StoreId}.", store.Id);
        }

        if (failed > 0)
            throw new InvalidOperationException($"End-of-day email failed for {failed} store(s).");

        return sent;
    }

    private async Task<List<OwnerEndOfDayEmail.CompletedOrder>> LoadCompletedOrdersAsync(
        Guid storeId,
        DateTime dayStartUtc,
        DateTime nowUtc,
        CancellationToken cancellationToken)
    {
        var orderIds = await _db.OrderStatusHistories.AsNoTracking()
            .Where(h =>
                h.Status == OrderStatus.Delivered &&
                h.CreatedAtUtc >= dayStartUtc &&
                h.CreatedAtUtc <= nowUtc &&
                h.Order.StoreId == storeId)
            .Select(h => h.OrderId)
            .Distinct()
            .ToListAsync(cancellationToken);

        if (orderIds.Count == 0)
            return [];

        var orders = await _db.Orders.AsNoTracking()
            .Where(o => orderIds.Contains(o.Id))
            .Select(o => new { o.Id, o.FulfillmentType, o.TotalAmount, o.PlacedAtUtc })
            .ToListAsync(cancellationToken);

        return orders
            .OrderBy(o => o.PlacedAtUtc)
            .Select(o => new OwnerEndOfDayEmail.CompletedOrder(
                ShortId(o.Id),
                FulfillmentLabel(o.FulfillmentType),
                o.TotalAmount))
            .ToList();
    }

    private async Task<List<OwnerEndOfDayEmail.StockLine>> LoadStockReceivedAsync(
        Guid storeId,
        DateTime dayStartUtc,
        DateTime nowUtc,
        CancellationToken cancellationToken)
    {
        var rows = await _db.StockReceipts.AsNoTracking()
            .Where(r =>
                r.StoreId == storeId &&
                r.InventoryItemId != null &&
                r.Quantity > 0 &&
                r.ReceivedAtUtc >= dayStartUtc &&
                r.ReceivedAtUtc <= nowUtc)
            .Select(r => new
            {
                ProductName = r.Product.Name,
                r.Quantity,
                r.SupplierName,
                r.InvoiceNumber,
                r.ReceivedAtUtc
            })
            .ToListAsync(cancellationToken);

        return rows
            .OrderBy(r => r.ReceivedAtUtc)
            .Select(r => new OwnerEndOfDayEmail.StockLine(r.ProductName, r.Quantity, r.SupplierName, r.InvoiceNumber))
            .ToList();
    }

    private async Task<List<OwnerEndOfDayEmail.AttentionLine>> LoadAttentionAsync(
        Guid storeId,
        DateOnly localDate,
        CancellationToken cancellationToken)
    {
        var lines = new List<OwnerEndOfDayEmail.AttentionLine>();
        var tomorrow = localDate.AddDays(1);

        var openOrders = await VisibleStoreOrders(storeId)
            .Where(o =>
                o.Status != OrderStatus.Delivered &&
                o.Status != OrderStatus.Cancelled &&
                o.Status != OrderStatus.Unavailable &&
                o.Status != OrderStatus.Returned &&
                o.Status != OrderStatus.ReturnRequested)
            .OrderBy(o => o.PlacedAtUtc)
            .Select(o => new { o.Id, o.Status, o.FulfillmentType })
            .ToListAsync(cancellationToken);

        foreach (var order in openOrders)
        {
            lines.Add(new OwnerEndOfDayEmail.AttentionLine(
                "Open order",
                $"#{ShortId(order.Id)} — {order.Status} — {FulfillmentLabel(order.FulfillmentType)}"));
        }

        var returns = await VisibleStoreOrders(storeId)
            .Where(o => o.Status == OrderStatus.ReturnRequested)
            .OrderBy(o => o.PlacedAtUtc)
            .Select(o => o.Id)
            .ToListAsync(cancellationToken);

        foreach (var orderId in returns)
            lines.Add(new OwnerEndOfDayEmail.AttentionLine("Return request", $"#{ShortId(orderId)}"));

        var stock = await _db.Inventory.AsNoTracking()
            .Where(i => i.Product.StoreId == storeId && i.Quantity > 0)
            .Select(i => new
            {
                i.ProductId,
                ProductName = i.Product.Name,
                Available = i.Quantity - i.ReservedQuantity,
                i.ExpiryDate,
                i.NeedsOwnerExpiry
            })
            .ToListAsync(cancellationToken);

        foreach (var lot in stock
                     .Where(i => !i.NeedsOwnerExpiry && i.Available > 0 && i.ExpiryDate >= localDate && i.ExpiryDate <= tomorrow)
                     .OrderBy(i => i.ExpiryDate)
                     .ThenBy(i => i.ProductName, StringComparer.OrdinalIgnoreCase))
        {
            var when = lot.ExpiryDate == localDate ? "expires today" : "expires tomorrow";
            lines.Add(new OwnerEndOfDayEmail.AttentionLine("Expiry", $"{lot.ProductName} — {when}, {lot.Available} left"));
        }

        foreach (var lot in stock
                     .Where(i => i.NeedsOwnerExpiry)
                     .OrderBy(i => i.ProductName, StringComparer.OrdinalIgnoreCase))
        {
            lines.Add(new OwnerEndOfDayEmail.AttentionLine(
                "Expiry date missing",
                $"{lot.ProductName} — {lot.Available} on hand"));
        }

        var lowStock = stock
            .GroupBy(i => i.ProductId)
            .Select(g => new
            {
                Name = g.First().ProductName,
                Available = g.Sum(x => Math.Max(0, x.Available))
            })
            .Where(x => x.Available > 0 && x.Available <= OwnerInventoryAlertRules.LowStockThreshold)
            .OrderBy(x => x.Available)
            .ThenBy(x => x.Name, StringComparer.OrdinalIgnoreCase);

        foreach (var item in lowStock)
            lines.Add(new OwnerEndOfDayEmail.AttentionLine("Low stock", $"{item.Name} — {item.Available} left"));

        return lines;
    }

    private IQueryable<Domain.Entities.Order> VisibleStoreOrders(Guid storeId) =>
        _db.Orders.AsNoTracking()
            .Where(o => o.StoreId == storeId)
            .Where(o => (o.PaymentMethod != PaymentMethod.OnlineCard && !o.ServiceFeeOnline)
                || o.PaymentStatus == PaymentStatus.Paid
                || o.PaymentStatus == PaymentStatus.Refunded
                || (o.ServiceFeeOnline && o.ServiceFeePaidAtUtc != null));

    private static DateTime LocalMidnightUtc(DateOnly localDate, TimeZoneInfo zone)
    {
        var localMidnight = DateTime.SpecifyKind(localDate.ToDateTime(TimeOnly.MinValue), DateTimeKind.Unspecified);
        return TimeZoneInfo.ConvertTimeToUtc(localMidnight, zone);
    }

    private static TimeZoneInfo ResolveZone(string? timeZoneId)
    {
        if (!string.IsNullOrWhiteSpace(timeZoneId))
        {
            try
            {
                return TimeZoneInfo.FindSystemTimeZoneById(timeZoneId.Trim());
            }
            catch (TimeZoneNotFoundException)
            {
            }
            catch (InvalidTimeZoneException)
            {
            }
        }

        return AustraliaEasternTime.Zone;
    }

    private static string ShortId(Guid id) => id.ToString("N")[..8].ToUpperInvariant();

    private static string FulfillmentLabel(FulfillmentType fulfillment) => fulfillment switch
    {
        FulfillmentType.StorePickup => "Pickup",
        FulfillmentType.StoreDelivery => "Store delivery",
        FulfillmentType.ThirdPartyDelivery => "Third-party delivery",
        _ => "Order"
    };
}
