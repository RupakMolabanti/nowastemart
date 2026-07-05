using Microsoft.Extensions.Options;
using Supermarket.Application.Posters.Interfaces;
using Supermarket.Application.Posters.Models;
using Supermarket.Infrastructure.AI;

namespace Supermarket.Infrastructure.Posters;

public sealed class PosterGenerationService : IPosterGenerationService
{
    private readonly OpenAiImageClient _imageClient;
    private readonly PosterAiOptions _options;
    private readonly AiProviderOptions _ai;

    public PosterGenerationService(
        OpenAiImageClient imageClient,
        PosterAiOptions options,
        AiProviderOptions ai)
    {
        _imageClient = imageClient;
        _options = options;
        _ai = ai;
    }

    public async Task<PosterGenerationResponse> GenerateAsync(
        PosterGenerationRequest request,
        Stream? productImageStream,
        string? productImageContentType,
        CancellationToken cancellationToken = default)
    {
        if (!_options.Enabled)
        {
            return new PosterGenerationResponse
            {
                AiEnabled = false,
                Message = "AI poster generation is disabled."
            };
        }

        if (string.IsNullOrWhiteSpace(_ai.OpenAiApiKey))
        {
            return new PosterGenerationResponse
            {
                AiEnabled = false,
                Message = "OpenAI API key is missing."
            };
        }

        if (string.IsNullOrWhiteSpace(request.ProductName))
        {
            return new PosterGenerationResponse
            {
                AiEnabled = true,
                Message = "Product name is required."
            };
        }

        byte[]? png = null;

        if (productImageStream is not null && productImageStream.CanRead)
        {
            await using var ms = new MemoryStream();
            await productImageStream.CopyToAsync(ms, cancellationToken);
            var bytes = ms.ToArray();
            if (bytes.Length > 0)
            {
                var prompt = PosterGenerationPromptBuilder.BuildWithProductPhoto(request);
                png = await _imageClient.GeneratePosterFromProductAsync(
                    bytes,
                    productImageContentType,
                    prompt,
                    cancellationToken);
            }
        }

        if (png is null || png.Length == 0)
        {
            var prompt = PosterGenerationPromptBuilder.Build(request);
            png = await _imageClient.GeneratePosterPngAsync(prompt, cancellationToken);
        }

        if (png is null || png.Length == 0)
        {
            return new PosterGenerationResponse
            {
                AiEnabled = true,
                Message = "AI poster generation failed. Try again or upload a product photo."
            };
        }

        return new PosterGenerationResponse
        {
            ImageBase64 = Convert.ToBase64String(png),
            AiEnabled = true,
            Message = request.Regenerate ? "New AI poster design generated." : null
        };
    }
}
