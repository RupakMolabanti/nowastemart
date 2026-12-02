using Supermarket.Application.Customer.Interfaces;
using Supermarket.Application.Customer.Models;

namespace Supermarket.Tests;

public sealed class FakeImperfectSaleWatchService : IImperfectSaleWatchService
{
    public Task<ImperfectSaleWatchStatusDto> WatchAsync(CancellationToken cancellationToken = default)
        => Task.FromResult(new ImperfectSaleWatchStatusDto(true, DateTime.UtcNow));

    public Task<ImperfectSaleWatchStatusDto> UnwatchAsync(CancellationToken cancellationToken = default)
        => Task.FromResult(new ImperfectSaleWatchStatusDto(false, null));

    public Task<ImperfectSaleWatchStatusDto> GetMineAsync(CancellationToken cancellationToken = default)
        => Task.FromResult(new ImperfectSaleWatchStatusDto(false, null));

    public Task NotifyImperfectSaleAvailableAsync(CancellationToken cancellationToken = default)
        => Task.CompletedTask;
}
