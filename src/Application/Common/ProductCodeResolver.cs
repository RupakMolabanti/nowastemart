using Supermarket.Domain.Entities;

namespace Supermarket.Application.Common;

/// <summary>
/// Barcode is the primary product identifier; SKU is optional (auto-filled from barcode when absent).
/// </summary>
public static class ProductCodeResolver
{
    public static string? DefaultSkuFromBarcode(string? barcode)
    {
        var digits = BarcodeNormalizer.DigitsOnly(barcode);
        return digits.Length >= 8 ? digits : null;
    }

    public static void EnsureSku(Product product, string? explicitSku = null)
    {
        if (!string.IsNullOrWhiteSpace(explicitSku))
        {
            product.Sku = explicitSku.Trim();
            return;
        }

        if (!string.IsNullOrWhiteSpace(product.Sku))
            return;

        var sku = DefaultSkuFromBarcode(product.Barcode);
        if (sku is not null)
            product.Sku = sku;
    }

    public static string DisplayCode(Product product)
    {
        if (!string.IsNullOrWhiteSpace(product.Barcode))
            return product.Barcode.Trim();

        return !string.IsNullOrWhiteSpace(product.Sku) ? product.Sku.Trim() : string.Empty;
    }

    public static string? ResolveImportCode(string? barcode, string? sku)
    {
        var barcodeDigits = BarcodeNormalizer.DigitsOnly(barcode);
        if (barcodeDigits.Length >= 8)
            return barcodeDigits;

        var trimmedSku = sku?.Trim();
        return string.IsNullOrWhiteSpace(trimmedSku) ? null : trimmedSku;
    }

    public static (Dictionary<string, Product> ByBarcode, Dictionary<string, Product> BySku, Dictionary<string, Product> ByNormalized)
        BuildLookups(IReadOnlyList<Product> products)
    {
        var byBarcode = new Dictionary<string, Product>(StringComparer.Ordinal);
        var bySku = new Dictionary<string, Product>(StringComparer.OrdinalIgnoreCase);
        var byNormalized = new Dictionary<string, Product>(StringComparer.Ordinal);

        foreach (var product in products)
        {
            if (!string.IsNullOrWhiteSpace(product.Barcode))
            {
                foreach (var key in BarcodeNormalizer.MatchKeys(product.Barcode))
                    byBarcode.TryAdd(key, product);
            }

            if (string.IsNullOrWhiteSpace(product.Sku))
                continue;

            var sku = product.Sku.Trim();
            if (sku.Length == 0)
                continue;

            bySku.TryAdd(sku, product);

            var normalized = NormalizeNumericKey(sku);
            if (normalized is not null)
                byNormalized.TryAdd(normalized, product);
        }

        return (byBarcode, bySku, byNormalized);
    }

    public static bool TryResolveFromLookups(
        string? code,
        Dictionary<string, Product> byBarcode,
        Dictionary<string, Product> bySku,
        Dictionary<string, Product> byNormalized,
        out Product product)
    {
        foreach (var key in BarcodeNormalizer.MatchKeys(code))
        {
            if (byBarcode.TryGetValue(key, out product!))
                return true;
        }

        var trimmed = code?.Trim();
        if (!string.IsNullOrWhiteSpace(trimmed))
        {
            if (bySku.TryGetValue(trimmed, out product!))
                return true;

            var normalized = NormalizeNumericKey(trimmed);
            if (normalized is not null && byNormalized.TryGetValue(normalized, out product!))
                return true;
        }

        product = null!;
        return false;
    }

    /// <summary>Maps POS codes like 0112 to catalog 112 (numeric codes only).</summary>
    public static string? NormalizeNumericKey(string code)
    {
        var trimmed = code.Trim();
        if (trimmed.Length == 0 || !trimmed.All(char.IsDigit))
            return null;

        var withoutLeadingZeros = trimmed.TrimStart('0');
        return withoutLeadingZeros.Length == 0 ? "0" : withoutLeadingZeros;
    }
}
