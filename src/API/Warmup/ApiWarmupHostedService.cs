using Microsoft.EntityFrameworkCore;
using Supermarket.Application.Common.Interfaces;

namespace Supermarket.API.Warmup;

/// <summary>
/// Keeps EF + the Postgres pool warm while the App Service process is alive.
/// Azure Always On / /api/health only prove liveness and intentionally skip the database.
/// </summary>
public sealed class ApiWarmupHostedService : BackgroundService
{
    private static readonly TimeSpan StartupDelay = TimeSpan.FromSeconds(20);
    private static readonly TimeSpan Interval = TimeSpan.FromSeconds(90);
    private readonly IServiceScopeFactory _scopeFactory;
    private readonly ILogger<ApiWarmupHostedService> _logger;

    public ApiWarmupHostedService(
        IServiceScopeFactory scopeFactory,
        ILogger<ApiWarmupHostedService> logger)
    {
        _scopeFactory = scopeFactory;
        _logger = logger;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        try
        {
            await Task.Delay(StartupDelay, stoppingToken);
        }
        catch (OperationCanceledException)
        {
            return;
        }

        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                using var scope = _scopeFactory.CreateScope();
                var db = scope.ServiceProvider.GetRequiredService<IApplicationDbContext>();
                // Cheap touch: one store id. Keeps the pool and model warm without loading catalogues.
                _ = await db.Stores.AsNoTracking()
                    .Select(s => s.Id)
                    .Take(1)
                    .CountAsync(stoppingToken);
            }
            catch (OperationCanceledException)
            {
                return;
            }
            catch (Exception ex)
            {
                _logger.LogDebug(ex, "Background API warmup tick failed");
            }

            try
            {
                await Task.Delay(Interval, stoppingToken);
            }
            catch (OperationCanceledException)
            {
                return;
            }
        }
    }
}
