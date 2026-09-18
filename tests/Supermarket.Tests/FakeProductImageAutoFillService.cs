using Supermarket.Application.Inventory.Interfaces;

namespace Supermarket.Tests;

internal sealed class FakeProductImageAutoFillService : IProductImageAutoFillService
{
    public Task<ProductImageAutoFillResult> TryFillMissingImageAsync(
        Guid storeId,
        Guid productId,
        CancellationToken cancellationToken = default)
        => Task.FromResult(new ProductImageAutoFillResult(false, false, "Skipped (test fake)."));

    public Task<bool> TryBeginImageBackfillAsync(Guid storeId, CancellationToken cancellationToken = default)
        => Task.FromResult(true);

    public Task<ProductImageBackfillResult> BackfillMissingImagesForStoreAsync(
        Guid storeId,
        CancellationToken cancellationToken = default)
        => Task.FromResult(new ProductImageBackfillResult(0, 0, 0, "Skipped (test fake)."));
}