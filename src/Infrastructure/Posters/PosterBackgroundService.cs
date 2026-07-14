using System.Security.Cryptography;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Application.Posters.Interfaces;
using Supermarket.Application.Posters.Models;
using Supermarket.Domain.Entities;
using Supermarket.Infrastructure.AI;
using Supermarket.Infrastructure.Persistence;

namespace Supermarket.Infrastructure.Posters;

public sealed class PosterBackgroundService : IPosterBackgroundService
{
    private readonly ApplicationDbContext _db;
    private readonly IImageStorageService _storage;
    private readonly OpenAiImageClient _imageClient;
    private readonly PosterAiOptions _options;

    public PosterBackgroundService(
        ApplicationDbContext db,
        IImageStorageService storage,
        OpenAiImageClient imageClient,
        PosterAiOptions options)
    {
        _db = db;
        _storage = storage;
        _imageClient = imageClient;
        _options = options;
    }

    public async Task<PosterBackgroundResponse> GetBackgroundAsync(
        PosterBackgroundRequest request,
        CancellationToken cancellationToken = default)
    {
        if (!_options.Enabled)
        {
            return new PosterBackgroundResponse
            {
                AiEnabled = false,
                Message = "AI poster backgrounds are disabled."
            };
        }

        var offerType = NormalizeOfferType(request.OfferType);
        var primary = NormalizeHex(request.PrimaryColor);
        var secondary = NormalizeHex(request.SecondaryColor);
        var cacheKey = BuildCacheKey(offerType, primary, secondary);

        if (!request.Regenerate)
        {
            var cached = await _db.PosterBackgroundCaches
                .AsNoTracking()
                .FirstOrDefaultAsync(
                    x => x.CacheKey == cacheKey && x.ExpiresAtUtc > DateTime.UtcNow,
                    cancellationToken);

            if (cached is not null)
            {
                return new PosterBackgroundResponse
                {
                    BackgroundUrl = cached.BackgroundUrl,
                    Cached = true,
                    AiEnabled = true
                };
            }
        }
        else
        {
            var existing = await _db.PosterBackgroundCaches
                .Where(x => x.CacheKey == cacheKey)
                .ToListAsync(cancellationToken);
            if (existing.Count > 0)
            {
                _db.PosterBackgroundCaches.RemoveRange(existing);
                await _db.SaveChangesAsync(cancellationToken);
            }
        }

        var prompt = PosterBackgroundPromptBuilder.Build(offerType, primary, secondary, request.StoreName);
        var png = await _imageClient.GenerateBackgroundPngAsync(prompt, cancellationToken);
        if (png is null || png.Length == 0)
        {
            return new PosterBackgroundResponse
            {
                AiEnabled = true,
                Message = "AI background generation is unavailable. Using template background instead."
            };
        }

        await using var stream = new MemoryStream(png);
        string backgroundUrl;
        try
        {
            backgroundUrl = await _storage.UploadPosterBackgroundAsync(stream, $"{cacheKey}.png", cancellationToken);
        }
        catch
        {
            return new PosterBackgroundResponse
            {
                AiEnabled = true,
                Message = "Could not store AI background. Using template background instead."
            };
        }

        var now = DateTime.UtcNow;
        var entry = new PosterBackgroundCache
        {
            CacheKey = cacheKey,
            OfferType = offerType,
            PrimaryColor = primary,
            SecondaryColor = secondary,
            BackgroundUrl = backgroundUrl,
            PromptUsed = prompt,
            CreatedAtUtc = now,
            ExpiresAtUtc = now.AddHours(Math.Max(1, _options.CacheHours))
        };

        _db.PosterBackgroundCaches.Add(entry);
        await _db.SaveChangesAsync(cancellationToken);

        return new PosterBackgroundResponse
        {
            BackgroundUrl = backgroundUrl,
            Cached = false,
            AiEnabled = true
        };
    }

    private static string NormalizeOfferType(string offerType)
    {
        var normalized = (offerType ?? "special_offer").Trim().ToLowerInvariant();
        return normalized switch
        {
            "weekly_offer" or "back_in_stock" or "damaged_product" or "special_offer"
                or "bogo_free" or "bogo_half" or "custom_message" => normalized,
            _ => "special_offer"
        };
    }

    private static string NormalizeHex(string hex)
    {
        var trimmed = (hex ?? "#1a2332").Trim().ToLowerInvariant();
        if (trimmed.StartsWith('#')) return trimmed;
        return $"#{trimmed}";
    }

    private string BuildCacheKey(string offerType, string primary, string secondary)
    {
        var raw = $"{_options.PromptVersion}|{offerType}|{primary}|{secondary}";
        var hash = SHA256.HashData(Encoding.UTF8.GetBytes(raw));
        return Convert.ToHexString(hash)[..24].ToLowerInvariant();
    }
}
