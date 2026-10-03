using Microsoft.Extensions.Logging;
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

        // When a real product photo is provided, composite it onto an AI background.
        // Do not ask the image model to redraw packaging (it invents lookalike products).
        if (productBytes is not null)
        {
            try
            {
                var offerType = PosterGenerationPromptBuilder.NormalizeOfferType(request.OfferType);
                var bgPrompt = PosterBackgroundPromptBuilder.Build(
                    offerType,
                    "#1a2332",
                    "#c9a962",
                    request.StoreName);
                var backgroundPng = await _imageClient.GenerateBackgroundPngAsync(bgPrompt, cancellationToken);

                var composite = PosterPhotoComposite.Compose(backgroundPng, productBytes, request);
                return new PosterGenerationResponse
                {
                    ImageBase64 = Convert.ToBase64String(composite),
                    AiEnabled = true,
                    Message = request.Regenerate
                        ? "New poster with your product photo."
                        : "Poster ready — your product photo is used as-is."
                };
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Photo-composite poster failed; falling back to full AI poster.");
            }
        }

        var prompt = PosterGenerationPromptBuilder.Build(request);
        var png = await _imageClient.GeneratePosterPngAsync(prompt, cancellationToken);

        if (png is null || png.Length == 0)
        {
            return new PosterGenerationResponse
            {
                AiEnabled = true,
                Message = "AI poster generation failed. Try again or upload a product photo."
            };
        }

        // OpenAI portrait sizes are 2:3; crop to our 4:5 delivery format.
        png = PosterPhotoComposite.CenterCropToPosterAspect(png);

        return new PosterGenerationResponse
        {
            ImageBase64 = Convert.ToBase64String(png),
            AiEnabled = true,
            Message = request.Regenerate ? "New AI poster design generated." : null
        };
    }
}
