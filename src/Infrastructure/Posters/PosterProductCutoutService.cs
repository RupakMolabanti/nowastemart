using Microsoft.Extensions.Options;
using Supermarket.Application.Posters.Interfaces;
using Supermarket.Application.Posters.Models;
using Supermarket.Infrastructure.AI;

namespace Supermarket.Infrastructure.Posters;

public sealed class PosterProductCutoutService : IPosterProductCutoutService
{
    private readonly OpenAiImageClient _imageClient;
    private readonly PosterAiOptions _options;
    private readonly AiProviderOptions _ai;

    public PosterProductCutoutService(
        OpenAiImageClient imageClient,
        PosterAiOptions options,
        AiProviderOptions ai)
    {
        _imageClient = imageClient;
        _options = options;
        _ai = ai;
    }

    public async Task<PosterProductCutoutResponse> ExtractProductAsync(
        Stream imageStream,
        string contentType,
        string? productName,
        CancellationToken cancellationToken = default)
    {
        if (!_options.CutoutEnabled)
        {
            return new PosterProductCutoutResponse
            {
                AiEnabled = false,
                Message = "OpenAI product cutout is disabled."
            };
        }

        if (string.IsNullOrWhiteSpace(_ai.OpenAiApiKey))
        {
            return new PosterProductCutoutResponse
            {
                AiEnabled = false,
                Message = "OpenAI API key is missing."
            };
        }

        await using var ms = new MemoryStream();
        await imageStream.CopyToAsync(ms, cancellationToken);
        var bytes = ms.ToArray();
        if (bytes.Length == 0)
        {
            return new PosterProductCutoutResponse
            {
                AiEnabled = true,
                Message = "Image was empty."
            };
        }

        var png = await _imageClient.ExtractProductCutoutPngAsync(bytes, contentType, productName, cancellationToken);
        if (png is null || png.Length == 0)
        {
            return new PosterProductCutoutResponse
            {
                AiEnabled = true,
                Provider = "openai",
                Message = "OpenAI cutout failed. Use browser fallback."
            };
        }

        return new PosterProductCutoutResponse
        {
            ImageBase64 = Convert.ToBase64String(png),
            AiEnabled = true,
            Provider = "openai",
        };
    }
}
