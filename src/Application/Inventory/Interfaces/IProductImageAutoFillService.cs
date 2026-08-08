namespace Supermarket.Application.Inventory.Interfaces;

public interface IProductImageAutoFillService
{
    /// <summary>
    /// If WooCommerce has no image for the matched product, fetch from Open Food Facts (by barcode),
    /// store in Azure when possible, update catalog ImageUrl, and push to WooCommerce.
    /// No-ops when WC already has an image or no barcode/source is available.
    /// </summary>
    Task<ProductImageAutoFillResult> TryFillMissingImageAsync(
        Guid storeId,
        Guid productId,
        CancellationToken cancellationToken = default);
}

public sealed record ProductImageAutoFillResult(
    bool Attempted,
    bool Filled,
    string Message);