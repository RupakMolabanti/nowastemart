using Supermarket.Application.Auth.Interfaces;
using System.Net.Http.Headers;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Supermarket.Application.Common;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Application.Inventory.Interfaces;
using Supermarket.Application.WooCommerce.Interfaces;
using Supermarket.Infrastructure.WooCommerce;

namespace Supermarket.Infrastructure.Inventory;

public sealed class ProductImageAutoFillService : IProductImageAutoFillService
{
    private readonly IApplicationDbContext _db;
    private readonly IStoreScopeService _storeScope;
    private readonly WooCommerceApiClient _wooClient;
    private readonly IWooCommerceIntegrationService _wooCommerce;
    private readonly IEnumerable<IExternalBarcodeProvider> _barcodeProviders;
    private readonly IImageStorageService _imageStorage;
    private readonly IHttpClientFactory _httpClientFactory;
    private readonly ILogger<ProductImageAutoFillService> _logger;

    public ProductImageAutoFillService(
        IApplicationDbContext db,
        IStoreScopeService storeScope,
        WooCommerceApiClient wooClient,
        IWooCommerceIntegrationService wooCommerce,
        IEnumerable<IExternalBarcodeProvider> barcodeProviders,
        IImageStorageService imageStorage,
        IHttpClientFactory httpClientFactory,
        ILogger<ProductImageAutoFillService> logger)
    {
        _db = db;
        _storeScope = storeScope;
        _wooClient = wooClient;
        _wooCommerce = wooCommerce;
        _barcodeProviders = barcodeProviders;
        _imageStorage = imageStorage;
        _httpClientFactory = httpClientFactory;
        _logger = logger;
    }

    public async Task<ProductImageAutoFillResult> TryFillMissingImageAsync(
        Guid storeId,
        Guid productId,
        CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);
        return await FillMissingImageCoreAsync(storeId, productId, cancellationToken);
    }

    public async Task<bool> TryBeginImageBackfillAsync(Guid storeId, CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);

        var staleBefore = DateTime.UtcNow.AddHours(-3);
        var started = DateTime.UtcNow;
        var rows = await _db.Stores
            .Where(s => s.Id == storeId
                && (s.ImageBackfillStartedAtUtc == null || s.ImageBackfillStartedAtUtc < staleBefore))
            .ExecuteUpdateAsync(
                setters => setters
                    .SetProperty(s => s.ImageBackfillStartedAtUtc, started)
                    .SetProperty(s => s.UpdatedAtUtc, started),
                cancellationToken);

        return rows > 0;
    }

    public async Task<ProductImageBackfillResult> BackfillMissingImagesForStoreAsync(
        Guid storeId,
        CancellationToken cancellationToken = default)
    {
        // Hangfire has no JWT/user context — do not call EnsureCanAccessStoreAsync here
        // (same pattern as WooCommerce SyncCatalogBackgroundAsync).
        try
        {
            var productIds = await _db.Products.AsNoTracking()
                .Where(p => p.StoreId == storeId && p.IsActive
                    && (p.ImageUrl == null || p.ImageUrl == ""))
                .Select(p => p.Id)
                .ToListAsync(cancellationToken);

            _logger.LogInformation(
                "Image backfill starting for store {StoreId}: {Count} products without images",
                storeId,
                productIds.Count);

            var filled = 0;
            var skipped = 0;

            foreach (var productId in productIds)
            {
                cancellationToken.ThrowIfCancellationRequested();
                try
                {
                    var result = await FillMissingImageCoreAsync(storeId, productId, cancellationToken);
                    if (result.Filled)
                        filled++;
                    else
                        skipped++;
                }
                catch (Exception ex)
                {
                    skipped++;
                    _logger.LogWarning(
                        ex,
                        "Product image backfill failed for store {StoreId} product {ProductId}",
                        storeId,
                        productId);
                }
            }

            var message =
                $"Image backfill finished: {filled} filled, {skipped} skipped of {productIds.Count} products without images.";
            _logger.LogInformation("Store {StoreId}: {Message}", storeId, message);
            return new ProductImageBackfillResult(productIds.Count, filled, skipped, message);
        }
        finally
        {
            try
            {
                await _db.Stores
                    .Where(s => s.Id == storeId)
                    .ExecuteUpdateAsync(
                        setters => setters
                            .SetProperty(s => s.ImageBackfillStartedAtUtc, (DateTime?)null)
                            .SetProperty(s => s.UpdatedAtUtc, DateTime.UtcNow),
                        CancellationToken.None);
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Could not clear image backfill flag for store {StoreId}", storeId);
            }
        }
    }

    private async Task<ProductImageAutoFillResult> FillMissingImageCoreAsync(
        Guid storeId,
        Guid productId,
        CancellationToken cancellationToken)
    {
        var product = await _db.Products
            .FirstOrDefaultAsync(p => p.Id == productId && p.StoreId == storeId && p.IsActive, cancellationToken);

        if (product is null)
            return new ProductImageAutoFillResult(false, false, "Product not found.");

        var connection = await _db.WooCommerceStoreConnections.AsNoTracking()
            .FirstOrDefaultAsync(c => c.StoreId == storeId && c.IsActive, cancellationToken);

        var wcHasImage = false;
        if (connection is not null)
        {
            var wcProduct = await FindWooProductAsync(connection, product, cancellationToken);
            wcHasImage = HasFeaturedImage(wcProduct);
            if (wcHasImage)
            {
                // Optionally mirror WC image into our catalog when we have none.
                if (string.IsNullOrWhiteSpace(product.ImageUrl))
                {
                    var src = wcProduct!.Images!
                        .Select(i => i.Src)
                        .FirstOrDefault(s => !string.IsNullOrWhiteSpace(s));
                    if (!string.IsNullOrWhiteSpace(src))
                    {
                        product.ImageUrl = src.Trim();
                        product.UpdatedAtUtc = DateTime.UtcNow;
                        await _db.SaveChangesAsync(cancellationToken);
                    }
                }

                return new ProductImageAutoFillResult(
                    true,
                    false,
                    "WooCommerce already has a product image — skipped auto-fetch.");
            }
        }

        // Owner-uploaded Azure images: push to WC if missing there; never replace with OFF.
        if (IsOwnerUploadedProductImage(product.ImageUrl))
        {
            if (connection is null)
                return new ProductImageAutoFillResult(true, false, "Product already has an owner-uploaded image.");

            var push = await _wooCommerce.PushProductImageAsync(storeId, productId, product.ImageUrl!, cancellationToken);
            return new ProductImageAutoFillResult(
                true,
                push.Updated,
                push.Updated
                    ? "Pushed existing owner image to WooCommerce."
                    : push.Message);
        }

        string? sourceUrl = null;
        if (!string.IsNullOrWhiteSpace(product.ImageUrl))
        {
            sourceUrl = product.ImageUrl.Trim();
        }
        else
        {
            var barcode = BarcodeNormalizer.DigitsOnly(product.Barcode ?? "");
            if (barcode.Length < 8)
            {
                return new ProductImageAutoFillResult(
                    true,
                    false,
                    "No image source — product has no barcode for Open Food Facts lookup.");
            }

            foreach (var provider in _barcodeProviders)
            {
                try
                {
                    var meta = await provider.LookupAsync(barcode, cancellationToken);
                    if (!string.IsNullOrWhiteSpace(meta?.ImageUrl))
                    {
                        sourceUrl = meta.ImageUrl.Trim();
                        break;
                    }
                }
                catch (Exception ex)
                {
                    _logger.LogDebug(ex, "Barcode image lookup failed via {Provider} for {Barcode}", provider.ProviderName, barcode);
                }
            }

            if (string.IsNullOrWhiteSpace(sourceUrl))
            {
                return new ProductImageAutoFillResult(
                    true,
                    false,
                    "No public product image found for this barcode.");
            }
        }

        var finalUrl = sourceUrl!;
        try
        {
            var stored = await TryDownloadAndStoreAsync(finalUrl, product.Barcode ?? product.Id.ToString("N"), cancellationToken);
            if (!string.IsNullOrWhiteSpace(stored))
                finalUrl = stored;
        }
        catch (Exception ex)
        {
            _logger.LogDebug(ex, "Could not mirror product image to Azure for {ProductId}; using source URL", productId);
        }

        if (!string.Equals(product.ImageUrl, finalUrl, StringComparison.Ordinal))
        {
            product.ImageUrl = finalUrl;
            product.UpdatedAtUtc = DateTime.UtcNow;
            await _db.SaveChangesAsync(cancellationToken);
        }

        if (connection is null)
        {
            return new ProductImageAutoFillResult(
                true,
                true,
                "Saved product image in NoWasteMart. WooCommerce is not connected.");
        }

        var pushResult = await _wooCommerce.PushProductImageAsync(storeId, productId, finalUrl, cancellationToken);
        return new ProductImageAutoFillResult(
            true,
            true,
            pushResult.Updated
                ? "Fetched product image and updated WooCommerce."
                : $"Saved product image in NoWasteMart. {pushResult.Message}");
    }

    private async Task<WooCommerceProduct?> FindWooProductAsync(
        Domain.Entities.WooCommerceStoreConnection connection,
        Domain.Entities.Product product,
        CancellationToken cancellationToken)
    {
        var lookupCodes = new List<string>();
        if (!string.IsNullOrWhiteSpace(product.Sku))
            lookupCodes.Add(product.Sku.Trim());
        if (!string.IsNullOrWhiteSpace(product.Barcode))
        {
            var barcode = product.Barcode.Trim();
            if (!lookupCodes.Contains(barcode, StringComparer.OrdinalIgnoreCase))
                lookupCodes.Add(barcode);
        }

        foreach (var code in lookupCodes)
        {
            try
            {
                var matches = await _wooClient.FindProductsBySkuAsync(
                    connection.SiteUrl,
                    connection.ConsumerKey,
                    connection.ConsumerSecret,
                    code,
                    cancellationToken);
                if (matches.Count > 0)
                    return matches[0];
            }
            catch (Exception ex)
            {
                _logger.LogDebug(ex, "WooCommerce lookup failed for code {Code}", code);
            }
        }

        return null;
    }

    private static bool HasFeaturedImage(WooCommerceProduct? product)
        => product?.Images is { Count: > 0 } images
           && images.Any(i => !string.IsNullOrWhiteSpace(i.Src));

    private static bool IsOwnerUploadedProductImage(string? imageUrl)
        => !string.IsNullOrWhiteSpace(imageUrl)
           && imageUrl.Contains("/product-images/", StringComparison.OrdinalIgnoreCase);

    private async Task<string?> TryDownloadAndStoreAsync(
        string imageUrl,
        string nameHint,
        CancellationToken cancellationToken)
    {
        // Azure may be unconfigured in local/dev — caller falls back to source URL.
        try
        {
            var http = _httpClientFactory.CreateClient("product-image-fetch");
            using var request = new HttpRequestMessage(HttpMethod.Get, imageUrl);
            request.Headers.UserAgent.Add(new ProductInfoHeaderValue("NoWasteMart", "1.0"));
            using var response = await http.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, cancellationToken);
            if (!response.IsSuccessStatusCode)
                return null;

            var contentType = response.Content.Headers.ContentType?.MediaType ?? "image/jpeg";
            if (!contentType.StartsWith("image/", StringComparison.OrdinalIgnoreCase))
                return null;

            var ext = contentType switch
            {
                "image/png" => ".png",
                "image/webp" => ".webp",
                "image/gif" => ".gif",
                _ => ".jpg"
            };

            await using var stream = await response.Content.ReadAsStreamAsync(cancellationToken);
            await using var buffer = new MemoryStream();
            await stream.CopyToAsync(buffer, cancellationToken);
            if (buffer.Length < 100 || buffer.Length > 8_000_000)
                return null;

            buffer.Position = 0;
            var safe = new string((nameHint ?? "product").Where(char.IsLetterOrDigit).Take(24).ToArray());
            if (safe.Length == 0) safe = "product";
            var fileName = $"auto-{safe}-{DateTime.UtcNow:yyyyMMddHHmmss}{ext}";
            return await _imageStorage.UploadProductImageAsync(buffer, fileName, cancellationToken);
        }
        catch (InvalidOperationException)
        {
            // Azure not configured
            return null;
        }
    }
}