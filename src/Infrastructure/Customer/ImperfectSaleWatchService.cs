using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Application.Customer.Interfaces;
using Supermarket.Application.Customer.Models;
using Supermarket.Application.Notifications.Interfaces;
using Supermarket.Domain.Entities;
using Supermarket.Domain.Enums;

namespace Supermarket.Infrastructure.Customer;

public sealed class ImperfectSaleWatchService : IImperfectSaleWatchService
{
    private readonly IApplicationDbContext _db;
    private readonly ICurrentUser _currentUser;
    private readonly ICustomerPushService _push;
    private readonly ILogger<ImperfectSaleWatchService> _logger;

    public ImperfectSaleWatchService(
        IApplicationDbContext db,
        ICurrentUser currentUser,
        ICustomerPushService push,
        ILogger<ImperfectSaleWatchService> logger)
    {
        _db = db;
        _currentUser = currentUser;
        _push = push;
        _logger = logger;
    }

    public async Task<ImperfectSaleWatchStatusDto> WatchAsync(CancellationToken cancellationToken = default)
    {
        EnsureCustomer();

        var existing = await _db.ImperfectSaleWatches
            .FirstOrDefaultAsync(w => w.CustomerId == _currentUser.UserId, cancellationToken);

        if (existing is null)
        {
            existing = new ImperfectSaleWatch { CustomerId = _currentUser.UserId };
            _db.ImperfectSaleWatches.Add(existing);
            await _db.SaveChangesAsync(cancellationToken);
        }

        return new ImperfectSaleWatchStatusDto(true, existing.CreatedAtUtc);
    }

    public async Task<ImperfectSaleWatchStatusDto> UnwatchAsync(CancellationToken cancellationToken = default)
    {
        EnsureCustomer();

        var row = await _db.ImperfectSaleWatches
            .FirstOrDefaultAsync(w => w.CustomerId == _currentUser.UserId, cancellationToken);
        if (row is not null)
        {
            _db.ImperfectSaleWatches.Remove(row);
            await _db.SaveChangesAsync(cancellationToken);
        }

        return new ImperfectSaleWatchStatusDto(false, null);
    }

    public async Task<ImperfectSaleWatchStatusDto> GetMineAsync(CancellationToken cancellationToken = default)
    {
        EnsureCustomer();

        var row = await _db.ImperfectSaleWatches.AsNoTracking()
            .FirstOrDefaultAsync(w => w.CustomerId == _currentUser.UserId, cancellationToken);

        return row is null
            ? new ImperfectSaleWatchStatusDto(false, null)
            : new ImperfectSaleWatchStatusDto(true, row.CreatedAtUtc);
    }

    public async Task NotifyImperfectSaleAvailableAsync(CancellationToken cancellationToken = default)
    {
        var watches = await _db.ImperfectSaleWatches.ToListAsync(cancellationToken);
        if (watches.Count == 0)
            return;

        const string title = "Imperfect sale";
        const string message = "New imperfect-sale items are available. Tap to browse and save.";

        foreach (var watch in watches)
        {
            try
            {
                await _push.NotifyCustomerAsync(
                    watch.CustomerId,
                    title,
                    message,
                    cancellationToken,
                    NotificationType.System);
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Imperfect-sale notify failed for customer {CustomerId}", watch.CustomerId);
            }
        }

        _db.ImperfectSaleWatches.RemoveRange(watches);
        await _db.SaveChangesAsync(cancellationToken);
    }

    private void EnsureCustomer()
    {
        if (_currentUser.Role != UserRole.Customer)
            throw new UnauthorizedAccessException("Customer access required.");
    }
}
