using Hangfire;
using Hangfire.States;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Supermarket.Application.Auth.Interfaces;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Application.Inventory.Interfaces;
using Supermarket.Application.Inventory.Models;
using Supermarket.Application.WooCommerce.Interfaces;
using Supermarket.Domain.Enums;

namespace Supermarket.Api.Controllers;

public sealed record CreateFromBarcodeBody(
    string Barcode,
    string Name,
    string? Category,
    decimal UnitPrice,
    decimal UnitCostPrice,
    string TaxType,
    string? Sku,
    int QuantityToAdd = 0,
    string? ExpiryDate = null,
    Guid? LinkToProductId = null);

public sealed record CreateSimpleProductBody(
    string Name,
    string? Category,
    decimal UnitPrice,
    string? Barcode = null,
    bool IsInStock = true);

public sealed record SetProductAvailabilityBody(
    bool IsInStock);

public sealed record UpdateProductBody(
    string? Category = null,
    int? Quantity = null,
    string? DisplayName = null);

[ApiController]
[Route("api/[controller]")]
[Authorize(Roles = "Owner,Admin")]
public sealed class ProductsController : ControllerBase
{
    private static readonly HashSet<string> AllowedImageContentTypes = new(StringComparer.OrdinalIgnoreCase)
    {
        "image/jpeg",
        "image/jpg",
        "image/png",
        "image/webp",
        "image/gif"
    };

    private readonly IOwnerProductCatalogService _products;
    private readonly IBarcodeScanService _barcodeScan;
    private readonly IStoreScopeService _storeScope;
    private readonly IImageStorageService _imageStorage;
    private readonly IWooCommerceIntegrationService _wooCommerce;
    private readonly IProductImageAutoFillService _productImageAutoFill;

    public ProductsController(
        IOwnerProductCatalogService products,
        IBarcodeScanService barcodeScan,
        IStoreScopeService storeScope,
        IImageStorageService imageStorage,
        IWooCommerceIntegrationService wooCommerce,
        IProductImageAutoFillService productImageAutoFill)
    {
        _products = products;
        _barcodeScan = barcodeScan;
        _storeScope = storeScope;
        _imageStorage = imageStorage;
        _wooCommerce = wooCommerce;
        _productImageAutoFill = productImageAutoFill;
    }

    [HttpGet]
    public async Task<IActionResult> List(
        [FromQuery] Guid storeId,
        [FromQuery] string? search,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 24,
        [FromQuery] bool clearanceOnly = false,
        [FromQuery] bool outOfStockOnly = false,
        [FromQuery] bool inStockOnly = false,
        [FromQuery] bool dealsOnly = false,
        [FromQuery] bool missingImageOnly = false,
        CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);
        return Ok(await _products.ListProductsAsync(
            storeId,
            search,
            page,
            pageSize,
            clearanceOnly,
            outOfStockOnly,
            inStockOnly,
            dealsOnly,
            missingImageOnly,
            cancellationToken));
    }

    [HttpGet("categories")]
    public async Task<IActionResult> ListCategories(
        [FromQuery] Guid storeId,
        CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);
        return Ok(await _products.ListCategoriesAsync(storeId, cancellationToken));
    }

    [HttpGet("by-barcode")]
    public async Task<IActionResult> GetByBarcode(
        [FromQuery] Guid storeId,
        [FromQuery] string code,
        CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);
        if (string.IsNullOrWhiteSpace(code))
            return BadRequest(new { title = "Barcode code is required." });

        var result = await _barcodeScan.ResolveAsync(storeId, code, cancellationToken);
        return Ok(result);
    }

    [HttpGet("similar")]
    public async Task<IActionResult> FindSimilar(
        [FromQuery] Guid storeId,
        [FromQuery] string name,
        [FromQuery] int max = 5,
        CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);
        if (string.IsNullOrWhiteSpace(name))
            return BadRequest(new { title = "Product name is required." });

        return Ok(await _products.FindSimilarProductsAsync(storeId, name, max, cancellationToken));
    }

    [HttpPost("from-barcode")]
    public async Task<IActionResult> CreateFromBarcode(
        [FromQuery] Guid storeId,
        [FromBody] CreateFromBarcodeBody body,
        CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);

        DateOnly? expiry = null;
        if (!string.IsNullOrWhiteSpace(body.ExpiryDate)
            && DateOnly.TryParse(body.ExpiryDate, out var parsedExpiry))
        {
            expiry = parsedExpiry;
        }

        if (!Enum.TryParse<StockTaxType>(body.TaxType, ignoreCase: true, out var taxType))
            return BadRequest(new { title = "Tax type must be Gst, GstFree, or NotApplicable." });

        var product = await _products.CreateProductFromBarcodeAsync(
            new CreateProductFromBarcodeRequest(
                storeId,
                body.Barcode,
                body.Name,
                body.Category,
                body.UnitPrice,
                body.UnitCostPrice,
                taxType,
                body.Sku,
                body.QuantityToAdd,
                expiry,
                body.LinkToProductId),
            cancellationToken);

        try
        {
            await _productImageAutoFill.TryFillMissingImageAsync(storeId, product.ProductId, cancellationToken);
            product = await _products.GetProductAsync(storeId, product.ProductId, cancellationToken) ?? product;
        }
        catch
        {
            // Product create succeeded — image fill is best-effort.
        }

        return Ok(product);
    }

    [HttpPost("simple")]
    public async Task<IActionResult> CreateSimple(
        [FromQuery] Guid storeId,
        [FromBody] CreateSimpleProductBody body,
        CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);
        try
        {
            var product = await _products.CreateSimpleCatalogProductAsync(
                new CreateSimpleCatalogProductRequest(
                    storeId,
                    body.Name,
                    body.Category,
                    body.UnitPrice,
                    body.Barcode,
                    body.IsInStock),
                cancellationToken);
            return Ok(product);
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { message = ex.Message, title = ex.Message });
        }
    }

    [HttpPatch("{productId:guid}/availability")]
    public async Task<IActionResult> SetAvailability(
        Guid productId,
        [FromQuery] Guid storeId,
        [FromBody] SetProductAvailabilityBody body,
        CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);
        try
        {
            return Ok(await _products.SetProductAvailabilityAsync(
                storeId,
                productId,
                body.IsInStock,
                cancellationToken));
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { message = ex.Message, title = ex.Message });
        }
    }

    [HttpPatch("{productId:guid}")]
    public async Task<IActionResult> UpdateProduct(
        Guid productId,
        [FromQuery] Guid storeId,
        [FromBody] UpdateProductBody body,
        CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);
        try
        {
            return Ok(await _products.UpdateProductAsync(
                storeId,
                productId,
                body.Category,
                body.Quantity,
                body.DisplayName,
                cancellationToken));
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { message = ex.Message, title = ex.Message });
        }
    }

    /// <summary>
    /// Upload a product photo for a store catalog item. Replaces any existing image URL.
    /// </summary>
    [HttpPost("{productId:guid}/image")]
    [RequestSizeLimit(10 * 1024 * 1024)]
    public async Task<IActionResult> UploadProductImage(
        Guid productId,
        [FromQuery] Guid storeId,
        IFormFile file,
        CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);

        if (file is null || file.Length == 0)
            return BadRequest(new { title = "Image file is required." });

        if (file.Length > 8 * 1024 * 1024)
            return BadRequest(new { title = "Image must be 8 MB or smaller." });

        var contentType = string.IsNullOrWhiteSpace(file.ContentType) ? "" : file.ContentType;
        var extension = Path.GetExtension(file.FileName ?? "").ToLowerInvariant();
        var looksLikeImage =
            AllowedImageContentTypes.Contains(contentType) ||
            extension is ".jpg" or ".jpeg" or ".png" or ".webp" or ".gif";

        if (!looksLikeImage)
            return BadRequest(new { title = "Upload a JPG, PNG, WEBP, or GIF image." });

        try
        {
            await using var stream = file.OpenReadStream();
            var fileName = string.IsNullOrWhiteSpace(file.FileName) ? "product.jpg" : file.FileName;
            var imageUrl = await _imageStorage.UploadProductImageAsync(stream, fileName, cancellationToken);
            var product = await _products.SetProductImageAsync(storeId, productId, imageUrl, cancellationToken);
            var wooPush = await _wooCommerce.PushProductImageAsync(storeId, productId, imageUrl, cancellationToken);

            return Ok(new
            {
                productId = product.ProductId,
                sku = product.Sku,
                stockCode = product.StockCode,
                barcode = product.Barcode,
                name = product.Name,
                category = product.Category,
                unitPrice = product.UnitPrice,
                imageUrl = product.ImageUrl,
                stockOnHand = product.StockOnHand,
                maxDiscountPercent = product.MaxDiscountPercent,
                nearestExpiry = product.NearestExpiry,
                needsOwnerExpiry = product.NeedsOwnerExpiry,
                wooCommerceUpdated = wooPush.Updated,
                wooCommerceMessage = wooPush.Message
            });
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { title = ex.Message });
        }
    }

    /// <summary>
    /// Import catalog rows (barcode, name, price). Idealpos stock listing .xls/.xlsx or CSV with Barcode, Name, Price.
    /// Existing products keep their current price; price from the file is used only for newly created products.
    /// </summary>
    [HttpPost("stores/{storeId:guid}/barcode-catalog-import")]
    [RequestSizeLimit(20 * 1024 * 1024)]
    public async Task<IActionResult> ImportBarcodeCatalog(
        Guid storeId,
        IFormFile file,
        CancellationToken cancellationToken = default)
    {
        if (file is null || file.Length == 0)
            return BadRequest(new { title = "File is required." });

        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);

        try
        {
            await using var stream = file.OpenReadStream();
            var result = await _products.ImportBarcodeCatalogAsync(storeId, stream, file.FileName, cancellationToken);
            return Ok(result);
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { title = ex.Message });
        }
    }

    /// <summary>
    /// Queue a background job that fetches images for every active product with no ImageUrl.
    /// </summary>
    [HttpPost("stores/{storeId:guid}/backfill-images")]
    public async Task<IActionResult> BackfillMissingImages(
        Guid storeId,
        CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);

        var started = await _productImageAutoFill.TryBeginImageBackfillAsync(storeId, cancellationToken);
        if (!started)
        {
            return Conflict(new
            {
                title = "Image backfill is already running for this store. Wait for it to finish before starting again."
            });
        }

        new BackgroundJobClient().Create<IProductImageAutoFillService>(
            s => s.BackfillMissingImagesForStoreAsync(storeId, default),
            new EnqueuedState("sync"));
        return Accepted(new
        {
            message =
                "Image backfill started in the background. Every product without a photo is checked one-by-one " +
                "(barcode lookup + optional WooCommerce push). Large catalogs can take a long time — leave this running. " +
                "Only barcodes found in public databases (e.g. Open Food Facts) will get photos."
        });
    }

    [HttpPost("stores/{storeId:guid}/stock-code-mapping")]
    public async Task<IActionResult> ApplyStockCodeMapping(
        Guid storeId,
        [FromBody] IReadOnlyList<StockCodeMappingLine> lines,
        CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);
        return Ok(await _products.ApplyStockCodeMappingAsync(new ApplyStockCodeMappingRequest(storeId, lines), cancellationToken));
    }

    [HttpPost("stores/{storeId:guid}/stock-code-mapping/import")]
    [RequestSizeLimit(20 * 1024 * 1024)]
    public async Task<IActionResult> ImportStockCodeMappingFile(
        Guid storeId,
        IFormFile file,
        CancellationToken cancellationToken = default)
    {
        if (file is null || file.Length == 0)
            return BadRequest(new { title = "File is required." });

        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);

        try
        {
            await using var stream = file.OpenReadStream();
            return Ok(await _products.ImportStockCodeMappingFileAsync(storeId, stream, file.FileName, cancellationToken));
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { title = ex.Message });
        }
    }

    [HttpPost("stores/{storeId:guid}/merge-duplicates")]
    public async Task<IActionResult> MergeDuplicateProducts(
        Guid storeId,
        CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);
        return Ok(await _products.MergeDuplicateProductsAsync(storeId, cancellationToken));
    }

    [HttpGet("{productId:guid}")]
    public async Task<IActionResult> Get(
        Guid productId,
        [FromQuery] Guid storeId,
        CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);
        var product = await _products.GetProductAsync(storeId, productId, cancellationToken);
        return product is null ? NotFound() : Ok(product);
    }
}
