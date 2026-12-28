namespace Supermarket.Application.Comms.Interfaces;

public interface IOwnerEndOfDayEmailService
{
    /// <summary>
    /// Emails each active store owner a close-of-day summary: orders completed, stock received,
    /// and items that need attention tomorrow. Sends at most once per store-local date.
    /// </summary>
    Task<int> SendDueEmailsAsync(DateTime? utcNow = null, CancellationToken cancellationToken = default);
}
