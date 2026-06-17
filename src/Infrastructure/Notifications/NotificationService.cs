using Microsoft.EntityFrameworkCore;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Application.Notifications.Interfaces;
using Supermarket.Application.Notifications.Models;
using Supermarket.Domain.Enums;

namespace Supermarket.Infrastructure.Notifications;

public sealed class NotificationService : INotificationService
{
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
        CancellationToken cancellationToken = default)
    {
        limit = Math.Clamp(limit, 1, 200);

        var query = _db.Notifications.AsNoTracking()
            .Where(n => n.UserId == _currentUser.UserId);

        if (type.HasValue)
            query = query.Where(n => n.Type == type.Value);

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

    public async Task<int> MarkAllReadAsync(NotificationType? type = null, CancellationToken cancellationToken = default)
    {
        var query = _db.Notifications.Where(n => n.UserId == _currentUser.UserId && !n.IsRead);
        if (type.HasValue)
            query = query.Where(n => n.Type == type.Value);

        var unread = await query.ToListAsync(cancellationToken);
        var now = DateTime.UtcNow;
        foreach (var n in unread)
        {
            n.IsRead = true;
            n.ReadAtUtc = now;
        }

        await _db.SaveChangesAsync(cancellationToken);
        return unread.Count;
    }
}
