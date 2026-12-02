using Supermarket.Application.Customer.Models;

namespace Supermarket.Application.Customer.Interfaces;

public interface IImperfectSaleWatchService
{
    Task<ImperfectSaleWatchStatusDto> WatchAsync(CancellationToken cancellationToken = default);
    Task<ImperfectSaleWatchStatusDto> UnwatchAsync(CancellationToken cancellationToken = default);
    Task<ImperfectSaleWatchStatusDto> GetMineAsync(CancellationToken cancellationToken = default);

    /// <summary>Notify watchers when imperfect-sale stock appears. One-shot: removes watches after notify.</summary>
    Task NotifyImperfectSaleAvailableAsync(CancellationToken cancellationToken = default);
}
