using Supermarket.Application.Common;
using Supermarket.Application.Inventory.Interfaces;using Supermarket.Application.Inventory.Models;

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
        var digits = BarcodeNormalizer.DigitsOnly(code);
        if (digits.Length < 8)
        {
            return new BarcodeScanResult(
                "not_found",
                code.Trim(),
                null,
                null,
                "Enter a valid EAN/barcode (at least 8 digits).");
        }

        var catalogProduct = await _catalog.GetProductByBarcodeAsync(storeId, code, cancellationToken);
        if (catalogProduct is not null)
        {
            return new BarcodeScanResult(
                "catalog",
                digits,
                catalogProduct,
                null,
                null);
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
                    : $"Matched by name in your catalog — EAN {catalogCode}.";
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
            "not_found",
            digits,
            null,
            null,
            "Not in your catalog yet — enter product details below to save it for future scans.");
    }
}
