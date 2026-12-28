namespace Supermarket.Application.Notifications.Interfaces;

public interface ICustomerDealReminderService
{
    Task<int> SendMorningAsync(CancellationToken cancellationToken = default);
    Task<int> SendAfternoonAsync(CancellationToken cancellationToken = default);
    Task<int> SendEveningAsync(CancellationToken cancellationToken = default);
    Task SetEnabledAsync(bool enabled, CancellationToken cancellationToken = default);
}
