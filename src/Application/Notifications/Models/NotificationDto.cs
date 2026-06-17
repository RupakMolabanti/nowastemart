using Supermarket.Domain.Enums;

namespace Supermarket.Application.Notifications.Models;

public sealed record NotificationDto(
    Guid Id,
    string Title,
    string Message,
    NotificationType Type,
    bool IsRead,
    DateTime CreatedAtUtc);
