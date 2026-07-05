using Supermarket.Application.Posters.Models;

namespace Supermarket.Application.Posters.Interfaces;

public interface IPosterProductCutoutService
{
    Task<PosterProductCutoutResponse> ExtractProductAsync(
        Stream imageStream,
        string contentType,
        string? productName,
        CancellationToken cancellationToken = default);
}
