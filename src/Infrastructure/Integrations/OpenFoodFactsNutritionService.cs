using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.Logging;
using Supermarket.Application.Common;
using Supermarket.Application.Common.Interfaces;

namespace Supermarket.Infrastructure.Integrations;

public sealed class OpenFoodFactsNutritionService : INutritionLookupService
{
    private static readonly JsonSerializerOptions JsonOptions = new() { PropertyNameCaseInsensitive = true };
    private readonly HttpClient _http;
    private readonly ILogger<OpenFoodFactsNutritionService> _logger;

    public OpenFoodFactsNutritionService(HttpClient http, ILogger<OpenFoodFactsNutritionService> logger)
    {
        _http = http;
        _logger = logger;
    }

    public async Task<string?> GetSummaryByBarcodeAsync(string barcode, CancellationToken cancellationToken = default)
    {
        var digits = BarcodeNormalizer.DigitsOnly(barcode);
        if (digits.Length < 8)
            return null;

        try
        {
            var url = $"https://world.openfoodfacts.org/api/v2/product/{Uri.EscapeDataString(digits)}.json?fields=product_name,nutriments";
            using var response = await _http.GetAsync(url, cancellationToken);
            if (!response.IsSuccessStatusCode)
                return null;

            await using var stream = await response.Content.ReadAsStreamAsync(cancellationToken);
            var doc = await JsonSerializer.DeserializeAsync<OffProductResponse>(stream, JsonOptions, cancellationToken);
            if (doc?.Product?.Nutriments is null)
                return null;

            var n = doc.Product.Nutriments;
            var parts = new List<string>();
            AppendPart(parts, "Protein", n.Proteins100G, "g");
            AppendPart(parts, "Sugar", n.Sugars100G, "g");
            AppendPart(parts, "Fat", n.Fat100G, "g");
            AppendPart(parts, "Fibre", n.Fiber100G, "g");
            AppendPart(parts, "Energy", n.EnergyKcal100G, "kcal");

            if (parts.Count == 0)
                return null;

            var name = string.IsNullOrWhiteSpace(doc.Product.ProductName) ? "Product" : doc.Product.ProductName.Trim();
            return $"{name} (per 100g): {string.Join(", ", parts)}. Source: Open Food Facts.";
        }
        catch (Exception ex)
        {
            _logger.LogDebug(ex, "Open Food Facts lookup failed for barcode {Barcode}", digits);
            return null;
        }
    }

    private static void AppendPart(List<string> parts, string label, double? value, string unit)
    {
        if (value is > 0)
            parts.Add($"{label} {value:0.#}{unit}");
    }

    private sealed class OffProductResponse
    {
        public OffProduct? Product { get; set; }
    }

    private sealed class OffProduct
    {
        public string? ProductName { get; set; }
        public OffNutriments? Nutriments { get; set; }
    }

    private sealed class OffNutriments
    {
        public double? Proteins100G { get; set; }
        public double? Sugars100G { get; set; }
        public double? Fat100G { get; set; }
        public double? Fiber100G { get; set; }
        public double? EnergyKcal100G { get; set; }
    }
}
