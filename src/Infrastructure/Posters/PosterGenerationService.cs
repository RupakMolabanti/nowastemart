using Microsoft.Extensions.Logging;
using Supermarket.Application.Posters.Interfaces;
using Supermarket.Application.Posters.Models;
using Supermarket.Infrastructure.AI;

namespace Supermarket.Infrastructure.Posters;

public sealed class PosterGenerationService : IPosterGenerationService
{
    private readonly OpenAiImageClient _imageClient;
    private readonly PosterAiOptions _options;
    private readonly AiProviderOptions _ai;
    private readonly ILogger<PosterGenerationService> _logger;

    public PosterGenerationService(
        OpenAiImageClient imageClient,
        PosterAiOptions options,
        AiProviderOptions ai,
        ILogger<PosterGenerationService> logger)
    {
        _imageClient = imageClient;
        _options = options;
        _ai = ai;
        _logger = logger;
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

        byte[]? productBytes = null;
        if (productImageStream is not null && productImageStream.CanRead)
        {
            await using var ms = new MemoryStream();
            await productImageStream.CopyToAsync(ms, cancellationToken);
            productBytes = ms.ToArray();
            if (productBytes.Length == 0)
                productBytes = null;
        }

        byte[]? png = null;
        string? usedPath = null;
        var format = PosterImageFitter.IsAppFormat(request.Format) ? "app" : "social";
        request.Format = format;
        var generationSize = PosterImageFitter.GenerationSize(format);

        // One image call: the model designs the whole poster around the product photo and offer facts.
        if (productBytes is not null)
        {
            var photoPrompt = PosterGenerationPromptBuilder.Build(request, hasProductPhoto: true);
            png = await _imageClient.GeneratePosterFromProductAsync(
                productBytes,
                productImageContentType,
                photoPrompt,
                generationSize,
                cancellationToken);
            if (png is { Length: > 0 })
                usedPath = "photo-edit";
            else
                _logger.LogWarning("Full AI poster-with-photo failed; falling back to text-only generation.");
        }

        if (png is null || png.Length == 0)
        {
            var textPrompt = PosterGenerationPromptBuilder.Build(request, hasProductPhoto: false);
            png = await _imageClient.GeneratePosterPngAsync(textPrompt, generationSize, cancellationToken);
            if (png is { Length: > 0 })
                usedPath = "text-only";
        }

        if (png is null || png.Length == 0)
        {
            return new PosterGenerationResponse
            {
                AiEnabled = true,
                Message = "AI poster generation failed. Try again or upload a clearer product photo."
            };
        }

        png = PosterImageFitter.Fit(png, format);

        var message = productBytes is not null && usedPath != "photo-edit"
            ? "Poster ready, but your product photo could not be used — the pack was drawn from the product name. Try regenerating."
            : request.Regenerate
                ? "New AI poster design ready."
                : usedPath == "photo-edit"
                    ? "Poster ready — designed around your product photo."
                    : "Poster ready.";

        return new PosterGenerationResponse
        {
            ImageBase64 = Convert.ToBase64String(png),
            AiEnabled = true,
            Message = message,
            Format = format
        };
    }
}
