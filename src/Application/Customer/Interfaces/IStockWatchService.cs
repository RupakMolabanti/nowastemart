using Supermarket.Application.Customer.Models;

namespace Supermarket.Application.Customer.Interfaces;

public interface IStockWatchService
{
    Task<StockWatchListDto> WatchAsync(Guid productId, CancellationToken cancellationToken = default);
    Task<StockWatchListDto> UnwatchAsync(Guid productId, CancellationToken cancellationToken = default);
    Task<StockWatchListDto> ListMineAsync(CancellationToken cancellationToken = default);

    /// <summary>Notify watchers when stock goes from zero to available. One-shot: removes watches after notify.</summary>
    Task NotifyBackInStockAsync(Guid productId, CancellationToken cancellationToken = default);
}
