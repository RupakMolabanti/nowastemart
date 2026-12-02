namespace Supermarket.Application.Common.Interfaces;

public interface IImageStorageService
{
    Task<string> UploadProductImageAsync(Stream stream, string fileName, CancellationToken cancellationToken = default);
    Task<string> UploadPosterBackgroundAsync(Stream stream, string fileName, CancellationToken cancellationToken = default);
    Task<string> UploadStoreLogoAsync(Stream stream, string fileName, CancellationToken cancellationToken = default);
    Task<string> UploadStoreBannerAsync(Stream stream, string fileName, CancellationToken cancellationToken = default);

    /// <summary>
    /// Ensure card/detail variants exist beside an existing Azure blob product image.
    /// No-op for non-blob or already-variant URLs. Returns true when variants were created or already present.
    /// </summary>
    Task<bool> EnsureProductImageVariantsAsync(string imageUrl, CancellationToken cancellationToken = default);
}
