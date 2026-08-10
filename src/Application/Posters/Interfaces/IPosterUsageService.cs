namespace Supermarket.Application.Posters.Interfaces;

public interface IPosterUsageService
{
    const int MonthlyLimit = 90;

    Task<PosterUsageStatus> GetUsageAsync(Guid storeId, CancellationToken cancellationToken = default);

    /// <summary>
    /// Increments the store's monthly poster counter. Throws when the limit is reached.
    /// </summary>
    Task<PosterUsageStatus> TryConsumeAsync(Guid storeId, CancellationToken cancellationToken = default);
}

public sealed record PosterUsageStatus(
    int Used,
    int Limit,
    int Remaining,
    int PeriodYearMonth);