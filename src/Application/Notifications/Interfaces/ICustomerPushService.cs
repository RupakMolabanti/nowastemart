using Supermarket.Domain.Enums;

namespace Supermarket.Application.Notifications.Interfaces;

public interface ICustomerPushService
{
    Task RegisterTokenAsync(string expoPushToken, string? platform, CancellationToken cancellationToken = default);

    Task NotifyCustomerAsync(
        Guid customerId,
        string title,
        string message,
        CancellationToken cancellationToken = default,
        NotificationType type = NotificationType.OrderUpdate,
        string? channelId = null);
}
