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

    /// <summary>
    /// Atomically marks the store as having an image backfill in progress.
    /// Returns false when another backfill is already running (or started within the last 3 hours).
    /// </summary>
    Task<bool> TryBeginImageBackfillAsync(Guid storeId, CancellationToken cancellationToken = default);

    /// <summary>
    /// Processes every active product in the store that has no ImageUrl (best-effort, sequential).
    /// Intended for Hangfire / background use — large catalogs can take a long time.
    /// </summary>
    Task<ProductImageBackfillResult> BackfillMissingImagesForStoreAsync(
        Guid storeId,
        CancellationToken cancellationToken = default);
}

public sealed record ProductImageAutoFillResult(
    bool Attempted,
    bool Filled,
    string Message);

public sealed record ProductImageBackfillResult(
    int Considered,
    int Filled,
    int Skipped,
    string Message);