using Supermarket.Application.Customer.Interfaces;
using Supermarket.Application.Customer.Models;

namespace Supermarket.Tests;

public sealed class FakeStockWatchService : IStockWatchService
{
    public Task<StockWatchListDto> WatchAsync(Guid productId, CancellationToken cancellationToken = default)
        => Task.FromResult(new StockWatchListDto(Array.Empty<StockWatchDto>()));

    public Task<StockWatchListDto> UnwatchAsync(Guid productId, CancellationToken cancellationToken = default)
        => Task.FromResult(new StockWatchListDto(Array.Empty<StockWatchDto>()));

    public Task<StockWatchListDto> ListMineAsync(CancellationToken cancellationToken = default)
        => Task.FromResult(new StockWatchListDto(Array.Empty<StockWatchDto>()));

    public Task NotifyBackInStockAsync(Guid productId, CancellationToken cancellationToken = default)
        => Task.CompletedTask;
}
