namespace Supermarket.Application.Common.Interfaces;

public interface IImageStorageService
{
    Task<string> UploadProductImageAsync(Stream stream, string fileName, CancellationToken cancellationToken = default);
    Task<string> UploadPosterBackgroundAsync(Stream stream, string fileName, CancellationToken cancellationToken = default);
    Task<string> UploadStoreLogoAsync(Stream stream, string fileName, CancellationToken cancellationToken = default);
    Task<string> UploadStoreBannerAsync(Stream stream, string fileName, CancellationToken cancellationToken = default);
}
