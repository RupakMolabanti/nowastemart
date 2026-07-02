using Supermarket.Application.Posters.Models;

namespace Supermarket.Application.Posters.Interfaces;

public interface IPosterBackgroundService
{
    Task<PosterBackgroundResponse> GetBackgroundAsync(PosterBackgroundRequest request, CancellationToken cancellationToken = default);
}
