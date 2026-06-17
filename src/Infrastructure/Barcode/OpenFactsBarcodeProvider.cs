using System.Net.Http.Headers;
using System.Text.Json;
using Microsoft.Extensions.Logging;
using Supermarket.Application.Common;
using Supermarket.Application.Inventory.Interfaces;
using Supermarket.Application.Inventory.Models;

namespace Supermarket.Infrastructure.Barcode;

/// <summary>
/// Free public barcode databases (Open Food / Beauty / Products Facts).
/// No API key — suitable when WooCommerce does not store EAN.
/// </summary>
public sealed class OpenFactsBarcodeProvider : IExternalBarcodeProvider
{
    private static readonly (string BaseUrl, string Label)[] Catalogs =
    [
        ("https://world.openfoodfacts.org", "Open Food Facts"),
        ("https://world.openbeautyfacts.org", "Open Beauty Facts"),
        ("https://world.openproductsfacts.org", "Open Products Facts")
    ];

    private readonly HttpClient _http;
    private readonly ILogger<OpenFactsBarcodeProvider> _logger;

    public OpenFactsBarcodeProvider(HttpClient http, ILogger<OpenFactsBarcodeProvider> logger)
    {
        _http = http;
        _logger = logger;
    }

    public string ProviderName => "open-facts";

    public async Task<ExternalBarcodeMetadata?> LookupAsync(string barcode, CancellationToken cancellationToken = default)
    {
        var digits = BarcodeNormalizer.DigitsOnly(barcode);
        if (digits.Length < 8)
            return null;

        foreach (var (baseUrl, label) in Catalogs)
        {
            try
            {
                var meta = await TryCatalogAsync(baseUrl, label, digits, cancellationToken);
                if (meta is not null)
                    return meta;
            }
            catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or JsonException)
            {
                _logger.LogDebug(ex, "Open Facts lookup failed for {Barcode} on {Catalog}", digits, label);
            }
        }

        return null;
    }

    private async Task<ExternalBarcodeMetadata?> TryCatalogAsync(
        string baseUrl,
        string label,
        string barcode,
        CancellationToken cancellationToken)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, $"{baseUrl}/api/v2/product/{barcode}.json");
        request.Headers.UserAgent.Add(new ProductInfoHeaderValue("StorePulse", "1.0"));

        using var response = await _http.SendAsync(request, cancellationToken);
        if (!response.IsSuccessStatusCode)
            return null;

        await using var stream = await response.Content.ReadAsStreamAsync(cancellationToken);
        using var doc = await JsonDocument.ParseAsync(stream, cancellationToken: cancellationToken);

        if (!doc.RootElement.TryGetProperty("status", out var status) || status.GetInt32() != 1)
            return null;

        if (!doc.RootElement.TryGetProperty("product", out var product))
            return null;

        var name = FirstNonEmpty(
            GetString(product, "product_name"),
            GetString(product, "product_name_en"),
            GetString(product, "generic_name"));

        if (string.IsNullOrWhiteSpace(name))
            return null;

        var brand = GetString(product, "brands");
        var category = SimplifyCategory(GetString(product, "categories"));
        var imageUrl = FirstNonEmpty(
            GetString(product, "image_front_url"),
            GetString(product, "image_url"));

        return new ExternalBarcodeMetadata(
            barcode,
            name.Trim(),
            string.IsNullOrWhiteSpace(brand) ? null : brand.Trim(),
            category,
            imageUrl,
            label);
    }

    private static string? GetString(JsonElement element, string property) =>
        element.TryGetProperty(property, out var value) && value.ValueKind == JsonValueKind.String
            ? value.GetString()
            : null;

    private static string? FirstNonEmpty(params string?[] values)
    {
        foreach (var value in values)
        {
            if (!string.IsNullOrWhiteSpace(value))
                return value;
        }

        return null;
    }

    private static string? SimplifyCategory(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw))
            return null;

        var first = raw.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).FirstOrDefault();
        if (string.IsNullOrWhiteSpace(first))
            return null;

        var colon = first.LastIndexOf(':');
        return colon >= 0 && colon < first.Length - 1
            ? first[(colon + 1)..].Replace('-', ' ')
            : first.Replace('-', ' ');
    }
}
