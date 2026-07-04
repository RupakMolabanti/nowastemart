using Supermarket.Application.Common;
using Supermarket.Application.Inventory.Interfaces;
using Supermarket.Application.Inventory.Models;

namespace Supermarket.Infrastructure.Barcode;

public sealed class BarcodeScanService : IBarcodeScanService
{
    private readonly IOwnerProductCatalogService _catalog;
    private readonly IEnumerable<IExternalBarcodeProvider> _providers;

    public BarcodeScanService(
        IOwnerProductCatalogService catalog,
        IEnumerable<IExternalBarcodeProvider> providers)
    {
        _catalog = catalog;
        _providers = providers;
    }

    public async Task<BarcodeScanResult> ResolveAsync(
        Guid storeId,
        string code,
        CancellationToken cancellationToken = default)
    {
        var trimmed = code.Trim();
        if (trimmed.Length == 0)
        {
            return new BarcodeScanResult(
                "not_found",
                trimmed,
                null,
                null,
                "Enter a product code or barcode.");
        }

        var catalogProduct = await _catalog.GetProductByScanCodeAsync(storeId, trimmed, cancellationToken);
        if (catalogProduct is not null)
        {
            var hint = ResolveCatalogHint(catalogProduct, trimmed);
            return new BarcodeScanResult(
                "catalog",
                trimmed,
                catalogProduct,
                null,
                hint);
        }

        var digits = BarcodeNormalizer.DigitsOnly(trimmed);
        if (digits.Length < 8)
        {
            return new BarcodeScanResult(
                "not_found",
                trimmed,
                null,
                null,
                "No product found for this code. Search by name or scan a valid EAN barcode.");
        }

        foreach (var provider in _providers)
        {
            var external = await provider.LookupAsync(digits, cancellationToken);
            if (external is null)
                continue;

            var byName = await _catalog.FindProductByNameAsync(storeId, external.Name, cancellationToken);
            if (byName is not null)
            {
                var catalogCode = !string.IsNullOrWhiteSpace(byName.Barcode) ? byName.Barcode.Trim()
                    : !string.IsNullOrWhiteSpace(byName.Sku) ? byName.Sku.Trim() : "";
                var skuHint = string.IsNullOrWhiteSpace(catalogCode)
                    ? "Matched by name in your catalog."
                    : $"Matched by name in your catalog — code {catalogCode}.";
                return new BarcodeScanResult(
                    "catalog_by_name",
                    digits,
                    byName,
                    external,
                    skuHint);
            }

            return new BarcodeScanResult(
                "external",
                digits,
                null,
                external,
                "Found in public barcode database — check similar catalog items below before creating a duplicate.",
                await _catalog.FindSimilarProductsAsync(storeId, external.Name, cancellationToken: cancellationToken));
        }

        return new BarcodeScanResult(
            "new_product",
            digits,
            null,
            null,
            "Not in your catalog yet — enter product details below to save it for future scans.");
    }

    private static string? ResolveCatalogHint(OwnerProductDto product, string scannedCode)
    {
        if (!string.IsNullOrWhiteSpace(product.Barcode)
            && string.Equals(product.Barcode.Trim(), scannedCode, StringComparison.OrdinalIgnoreCase))
        {
            return null;
        }

        if (!string.IsNullOrWhiteSpace(product.Sku)
            && string.Equals(product.Sku.Trim(), scannedCode, StringComparison.OrdinalIgnoreCase))
        {
            return "Matched by SKU in your catalog.";
        }

        if (!string.IsNullOrWhiteSpace(product.StockCode)
            && string.Equals(product.StockCode.Trim(), scannedCode, StringComparison.OrdinalIgnoreCase))
        {
            return "Matched by stock code in your catalog.";
        }

        return "Matched in your catalog.";
    }
}
