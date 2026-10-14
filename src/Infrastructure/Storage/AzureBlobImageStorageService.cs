using Azure.Storage.Blobs;
using Azure.Storage.Blobs.Models;
using Microsoft.Extensions.Options;
using Supermarket.Application.Common.Interfaces;

namespace Supermarket.Infrastructure.Storage;

public sealed class AzureBlobImageStorageService : IImageStorageService
{
    private readonly AzureStorageOptions _options;
    private BlobContainerClient? _productImages;
    private BlobContainerClient? _posterBackgrounds;

    public AzureBlobImageStorageService(IOptions<AzureStorageOptions> options)
    {
        _options = options.Value;
    }

    public Task<string> UploadProductImageAsync(Stream stream, string fileName, CancellationToken cancellationToken = default)
        => UploadAsync(GetProductImagesContainer(), stream, fileName, cancellationToken);

    public Task<string> UploadPosterBackgroundAsync(Stream stream, string fileName, CancellationToken cancellationToken = default)
        => UploadAsync(GetPosterBackgroundsContainer(), stream, fileName, cancellationToken);

    public Task<string> UploadStoreLogoAsync(Stream stream, string fileName, CancellationToken cancellationToken = default)
        => UploadAsync(GetProductImagesContainer(), stream, fileName, cancellationToken);

    public Task<string> UploadStoreBannerAsync(Stream stream, string fileName, CancellationToken cancellationToken = default)
        => UploadAsync(GetProductImagesContainer(), stream, fileName, cancellationToken);

    private BlobContainerClient GetProductImagesContainer()
        => _productImages ??= GetContainer(_options.ProductImagesContainer);

    private BlobContainerClient GetPosterBackgroundsContainer()
        => _posterBackgrounds ??= GetContainer(_options.PosterBackgroundsContainer);

    private BlobContainerClient GetContainer(string containerName)
    {
        if (!_options.IsConfigured)
            throw new InvalidOperationException("AzureStorage:ConnectionString is not configured.");

        var serviceClient = new BlobServiceClient(_options.ConnectionString);
        return serviceClient.GetBlobContainerClient(containerName);
    }

    private static async Task<string> UploadAsync(
        BlobContainerClient container,
        Stream stream,
        string fileName,
        CancellationToken cancellationToken)
    {
        await container.CreateIfNotExistsAsync(PublicAccessType.Blob, cancellationToken: cancellationToken);

        var extension = Path.GetExtension(fileName);
        if (string.IsNullOrWhiteSpace(extension))
            extension = ".jpg";

        var blobName = $"{Guid.NewGuid():N}{extension.ToLowerInvariant()}";
        var blob = container.GetBlobClient(blobName);
        var headers = new BlobHttpHeaders
        {
            ContentType = ResolveContentType(extension),
            CacheControl = "public, max-age=31536000, immutable"
        };

        await blob.UploadAsync(stream, new BlobUploadOptions { HttpHeaders = headers }, cancellationToken);
        return blob.Uri.ToString();
    }

    private static string ResolveContentType(string extension) => extension.ToLowerInvariant() switch
    {
        ".png" => "image/png",
        ".webp" => "image/webp",
        ".gif" => "image/gif",
        ".svg" => "image/svg+xml",
        _ => "image/jpeg"
    };
}
