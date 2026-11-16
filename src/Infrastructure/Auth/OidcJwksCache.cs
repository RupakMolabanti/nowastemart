using System.Collections.Concurrent;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.IdentityModel.Tokens;

namespace Supermarket.Infrastructure.Auth;

/// <summary>
/// Caches Apple/Google JWKS so Sign in with Apple/Google does not download keys on every login.
/// </summary>
public sealed class OidcJwksCache
{
    private static readonly TimeSpan CacheDuration = TimeSpan.FromHours(6);
    private readonly IHttpClientFactory _httpClientFactory;
    private readonly IMemoryCache _cache;
    private readonly ConcurrentDictionary<string, SemaphoreSlim> _locks = new(StringComparer.Ordinal);

    public OidcJwksCache(IHttpClientFactory httpClientFactory, IMemoryCache cache)
    {
        _httpClientFactory = httpClientFactory;
        _cache = cache;
    }

    public Task<IReadOnlyList<SecurityKey>> GetAppleKeysAsync(CancellationToken cancellationToken)
        => GetKeysAsync(
            "apple-jwks",
            "https://appleid.apple.com/auth/keys",
            cancellationToken);

    public Task<IReadOnlyList<SecurityKey>> GetGoogleKeysAsync(CancellationToken cancellationToken)
        => GetKeysAsync(
            "google-jwks",
            "https://www.googleapis.com/oauth2/v3/certs",
            cancellationToken);

    private async Task<IReadOnlyList<SecurityKey>> GetKeysAsync(
        string cacheKey,
        string url,
        CancellationToken cancellationToken)
    {
        if (_cache.TryGetValue(cacheKey, out IReadOnlyList<SecurityKey>? cached) && cached is { Count: > 0 })
            return cached;

        var gate = _locks.GetOrAdd(cacheKey, _ => new SemaphoreSlim(1, 1));
        await gate.WaitAsync(cancellationToken);
        try
        {
            if (_cache.TryGetValue(cacheKey, out cached) && cached is { Count: > 0 })
                return cached;

            var client = _httpClientFactory.CreateClient("oidc-jwks");
            using var res = await client.GetAsync(url, cancellationToken);
            res.EnsureSuccessStatusCode();
            var json = await res.Content.ReadAsStringAsync(cancellationToken);
            var jwks = new JsonWebKeySet(json);
            IReadOnlyList<SecurityKey> keys = jwks.GetSigningKeys().ToList();
            if (keys.Count == 0)
                throw new InvalidOperationException($"No signing keys returned from {url}.");

            _cache.Set(cacheKey, keys, CacheDuration);
            return keys;
        }
        finally
        {
            gate.Release();
        }
    }
}
