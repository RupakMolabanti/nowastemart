using System.Text.Json;
using Microsoft.Extensions.Logging;
using Supermarket.Application.Stores.Interfaces;

namespace Supermarket.Infrastructure.Stores;

/// <summary>Resolves store pins via Photon (OSM). Same approach as the customer app geocoder.</summary>
public sealed class PhotonStoreGeocoder : IStoreGeocoder
{
    private static readonly JsonSerializerOptions JsonOptions = new() { PropertyNameCaseInsensitive = true };

    private readonly IHttpClientFactory _httpClientFactory;
    private readonly ILogger<PhotonStoreGeocoder> _logger;

    public PhotonStoreGeocoder(IHttpClientFactory httpClientFactory, ILogger<PhotonStoreGeocoder> logger)
    {
        _httpClientFactory = httpClientFactory;
        _logger = logger;
    }

    public async Task<(double Latitude, double Longitude)?> GeocodeAsync(
        string? addressLine1,
        string? city,
        string? postalCode,
        CancellationToken cancellationToken = default)
    {
        var query = string.Join(", ", new[]
            {
                addressLine1?.Trim(),
                city?.Trim(),
                postalCode?.Trim(),
                "Australia"
            }.Where(p => !string.IsNullOrWhiteSpace(p)));

        if (query.Equals("Australia", StringComparison.OrdinalIgnoreCase))
            return null;

        try
        {
            var client = _httpClientFactory.CreateClient("store-geocoder");
            var url = $"api/?limit=1&lang=en&q={Uri.EscapeDataString(query)}";
            using var response = await client.GetAsync(url, cancellationToken);
            if (!response.IsSuccessStatusCode)
            {
                _logger.LogWarning("Store geocode failed ({Status}) for {Query}", (int)response.StatusCode, query);
                return null;
            }

            await using var stream = await response.Content.ReadAsStreamAsync(cancellationToken);
            var body = await JsonSerializer.DeserializeAsync<PhotonResponse>(stream, JsonOptions, cancellationToken);
            var coords = body?.Features?.FirstOrDefault()?.Geometry?.Coordinates;
            if (coords is { Count: >= 2 })
            {
                var longitude = coords[0];
                var latitude = coords[1];
                if (IsPlausibleAustralia(latitude, longitude))
                    return (latitude, longitude);
            }

            _logger.LogWarning("Store geocode returned no usable pin for {Query}", query);
            return null;
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Store geocode error for {Query}", query);
            return null;
        }
    }

    private static bool IsPlausibleAustralia(double latitude, double longitude)
        => latitude is >= -45 and <= -10 && longitude is >= 112 and <= 154;

    private sealed class PhotonResponse
    {
        public List<PhotonFeature>? Features { get; set; }
    }

    private sealed class PhotonFeature
    {
        public PhotonGeometry? Geometry { get; set; }
    }

    private sealed class PhotonGeometry
    {
        public List<double>? Coordinates { get; set; }
    }
}