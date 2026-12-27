using Supermarket.Application.Notifications.Models;
using Supermarket.Domain.Enums;

namespace Supermarket.Application.Notifications.Interfaces;

public interface INotificationService
{
    Task<IReadOnlyList<NotificationDto>> ListForCurrentUserAsync(
        NotificationType? type = null,
        bool unreadOnly = false,
        int limit = 50,
        CancellationToken cancellationToken = default,
        IReadOnlyCollection<NotificationType>? types = null);

    Task<IReadOnlyDictionary<NotificationType, int>> UnreadCountsForCurrentUserAsync(
        CancellationToken cancellationToken = default);

    Task MarkReadAsync(Guid notificationId, CancellationToken cancellationToken = default);

    Task<int> MarkAllReadAsync(
        NotificationType? type = null,
        CancellationToken cancellationToken = default,
        IReadOnlyCollection<NotificationType>? types = null);
}
