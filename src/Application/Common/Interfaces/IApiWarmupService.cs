namespace Supermarket.Application.Common.Interfaces;

public interface IApiWarmupService
{
    Task<ApiWarmupResult> WarmAsync(CancellationToken cancellationToken = default);
}

public sealed record ApiWarmupResult(
    bool Ok,
    long DbMs,
    long HomeMs,
    long CategoriesMs,
    string? Error);
