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

        // Photo path: AI-enhance the pack (same product, cleaner shot) + fresh AI backdrop + drawn offer text.
        // Avoids inventing a different lookalike pack, and avoids pasting a blurry catalog photo as-is.
        if (productBytes is not null)
        {
            try
            {
                var offerType = PosterGenerationPromptBuilder.NormalizeOfferType(request.OfferType);
                var bgPrompt = PosterBackgroundPromptBuilder.Build(
                    offerType,
                    "#1a2332",
                    "#e8a317",
                    request.StoreName);
                if (request.Regenerate)
                {
                    bgPrompt +=
                        " This is a regenerate — invent a clearly different backdrop (new lighting, colour mood, and composition).";
                }

                var enhanceTask = _imageClient.EnhanceProductPhotoAsync(
                    productBytes,
                    productImageContentType,
                    request.ProductName,
                    cancellationToken);
                var backgroundTask = _imageClient.GenerateBackgroundPngAsync(bgPrompt, cancellationToken);
                await Task.WhenAll(enhanceTask, backgroundTask);

                var enhancedProduct = await enhanceTask;
                var backgroundPng = await backgroundTask;
                var heroBytes = enhancedProduct is { Length: > 0 } ? enhancedProduct : productBytes;
                if (enhancedProduct is null || enhancedProduct.Length == 0)
                    _logger.LogWarning("Product enhance failed; compositing the original catalog photo.");

                png = PosterPhotoComposite.Compose(backgroundPng, heroBytes, request);
                if (png is { Length: > 0 })
                    usedPath = enhancedProduct is { Length: > 0 } ? "enhanced-composite" : "photo-composite";
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Enhanced photo-composite poster failed; falling back to text-only generation.");
                png = null;
            }
        }

        if (png is null || png.Length == 0)
        {
            var textPrompt = PosterGenerationPromptBuilder.Build(request, hasProductPhoto: false);
            png = await _imageClient.GeneratePosterPngAsync(textPrompt, cancellationToken);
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

        var message = request.Regenerate
            ? "New poster design ready — enhanced product on a fresh background."
            : usedPath switch
            {
                "enhanced-composite" => "Poster ready — AI-enhanced product on a new background.",
                "photo-composite" => "Poster ready — your product photo on a new AI background.",
                _ => "Poster ready."
            };

        return new PosterGenerationResponse
        {
            ImageBase64 = Convert.ToBase64String(png),
            AiEnabled = true,
            Message = message
        };
    }
}
