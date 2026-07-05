using Supermarket.Application.Posters.Models;

namespace Supermarket.Application.Posters.Interfaces;

public interface IPosterGenerationService
{
    Task<PosterGenerationResponse> GenerateAsync(
        PosterGenerationRequest request,
        Stream? productImageStream,
        string? productImageContentType,
        CancellationToken cancellationToken = default);
}
