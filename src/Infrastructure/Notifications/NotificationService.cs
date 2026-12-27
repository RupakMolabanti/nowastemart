using Microsoft.EntityFrameworkCore;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Application.Notifications.Interfaces;
using Supermarket.Application.Notifications.Models;
using Supermarket.Domain.Entities;
using Supermarket.Domain.Enums;

namespace Supermarket.Infrastructure.Notifications;

public sealed class NotificationService : INotificationService
{
    private const int MarkReadBatchSize = 1000;

    private readonly IApplicationDbContext _db;
    private readonly ICurrentUser _currentUser;

    public NotificationService(IApplicationDbContext db, ICurrentUser currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    public async Task<IReadOnlyList<NotificationDto>> ListForCurrentUserAsync(
        NotificationType? type = null,
        bool unreadOnly = false,
        int limit = 50,
        CancellationToken cancellationToken = default,
        IReadOnlyCollection<NotificationType>? types = null)
    {
        limit = Math.Clamp(limit, 1, 200);

        var query = FilterByType(
            _db.Notifications.AsNoTracking().Where(n => n.UserId == _currentUser.UserId),
            type,
            types);

        if (unreadOnly)
            query = query.Where(n => !n.IsRead);

        return await query
            .OrderByDescending(n => n.CreatedAtUtc)
            .Take(limit)
            .Select(n => new NotificationDto(
                n.Id,
                n.Title,
                n.Message,
                n.Type,
                n.IsRead,
                n.CreatedAtUtc))
            .ToListAsync(cancellationToken);
    }

    public async Task<IReadOnlyDictionary<NotificationType, int>> UnreadCountsForCurrentUserAsync(
        CancellationToken cancellationToken = default)
        => await _db.Notifications.AsNoTracking()
            .Where(n => n.UserId == _currentUser.UserId && !n.IsRead)
            .GroupBy(n => n.Type)
            .Select(g => new { Type = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.Type, x => x.Count, cancellationToken);

    public async Task MarkReadAsync(Guid notificationId, CancellationToken cancellationToken = default)
    {
        var notification = await _db.Notifications
            .FirstOrDefaultAsync(n => n.Id == notificationId && n.UserId == _currentUser.UserId, cancellationToken);

        if (notification is null)
            throw new InvalidOperationException("Notification not found.");

        notification.IsRead = true;
        notification.ReadAtUtc = DateTime.UtcNow;
        await _db.SaveChangesAsync(cancellationToken);
    }

    public async Task<int> MarkAllReadAsync(
        NotificationType? type = null,
        CancellationToken cancellationToken = default,
        IReadOnlyCollection<NotificationType>? types = null)
    {
        var query = FilterByType(
            _db.Notifications.Where(n => n.UserId == _currentUser.UserId && !n.IsRead),
            type,
            types);

        var now = DateTime.UtcNow;
        var updated = 0;
        while (true)
        {
            var batch = await query
                .OrderBy(n => n.Id)
                .Take(MarkReadBatchSize)
                .ToListAsync(cancellationToken);
            if (batch.Count == 0)
                break;

            foreach (var n in batch)
            {
                n.IsRead = true;
                n.ReadAtUtc = now;
            }

            await _db.SaveChangesAsync(cancellationToken);
            updated += batch.Count;
            if (batch.Count < MarkReadBatchSize)
                break;
        }

        return updated;
    }

    private static IQueryable<Notification> FilterByType(
        IQueryable<Notification> query,
        NotificationType? type,
        IReadOnlyCollection<NotificationType>? types)
    {
        if (type.HasValue)
            return query.Where(n => n.Type == type.Value);
        if (types is { Count: > 0 })
        {
            var list = types.Distinct().ToList();
            return query.Where(n => list.Contains(n.Type));
        }

        return query;
    }
}
