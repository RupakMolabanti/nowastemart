using Supermarket.Application.Common.Interfaces;

namespace Supermarket.API.Warmup;

/// <summary>
/// Keeps EF + shopper catalogue paths warm while the App Service process is alive.
/// Azure Always On should hit /api/warmup (not /api/health) so the pool stays hot after recycles.
/// </summary>
public sealed class ApiWarmupHostedService : BackgroundService
{
    private static readonly TimeSpan StartupDelay = TimeSpan.FromSeconds(20);
    private static readonly TimeSpan Interval = TimeSpan.FromSeconds(60);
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
                var warmup = scope.ServiceProvider.GetRequiredService<IApiWarmupService>();
                var result = await warmup.WarmAsync(stoppingToken);
                if (!result.Ok)
                {
                    _logger.LogDebug(
                        "Background API warmup degraded db={DbMs}ms home={HomeMs}ms categories={CategoriesMs}ms error={Error}",
                        result.DbMs,
                        result.HomeMs,
                        result.CategoriesMs,
                        result.Error);
                }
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
