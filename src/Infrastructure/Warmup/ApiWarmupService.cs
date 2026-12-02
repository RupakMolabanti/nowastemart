using System.Diagnostics;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Application.Customer.Interfaces;

namespace Supermarket.Infrastructure.Warmup;

public sealed class ApiWarmupService : IApiWarmupService
{
    private readonly IApplicationDbContext _db;
    private readonly ICustomerCatalogService _catalog;
    private readonly ILogger<ApiWarmupService> _logger;

    public ApiWarmupService(
        IApplicationDbContext db,
        ICustomerCatalogService catalog,
        ILogger<ApiWarmupService> logger)
    {
        _db = db;
        _catalog = catalog;
        _logger = logger;
    }

    public async Task<ApiWarmupResult> WarmAsync(CancellationToken cancellationToken = default)
    {
        long dbMs = 0, homeMs = 0, categoriesMs = 0;
        try
        {
            var sw = Stopwatch.StartNew();
            _ = await _db.Stores.AsNoTracking()
                .Select(s => s.Id)
                .Take(1)
                .CountAsync(cancellationToken);
            dbMs = sw.ElapsedMilliseconds;

            sw.Restart();
            _ = await _catalog.GetHomeDiscountsAsync(1, 1, cancellationToken);
            homeMs = sw.ElapsedMilliseconds;

            sw.Restart();
            _ = await _catalog.GetCategoriesAsync(cancellationToken);
            categoriesMs = sw.ElapsedMilliseconds;

            return new ApiWarmupResult(true, dbMs, homeMs, categoriesMs, null);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "API warmup work failed");
            return new ApiWarmupResult(false, dbMs, homeMs, categoriesMs, ex.Message);
        }
    }
}
