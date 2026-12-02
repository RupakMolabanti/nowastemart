using Azure.Storage.Blobs;
using Azure.Storage.Blobs.Models;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Supermarket.Application.Common.Interfaces;

namespace Supermarket.Infrastructure.Storage;

public sealed class AzureBlobImageStorageService : IImageStorageService
{
    private readonly AzureStorageOptions _options;
    private readonly ILogger<AzureBlobImageStorageService> _logger;
    private BlobContainerClient? _productImages;
    private BlobContainerClient? _posterBackgrounds;

    public AzureBlobImageStorageService(
        IOptions<AzureStorageOptions> options,
        ILogger<AzureBlobImageStorageService> logger)
    {
        _options = options.Value;
        _logger = logger;
    }

    public Task<string> UploadProductImageAsync(Stream stream, string fileName, CancellationToken cancellationToken = default)
        => UploadAsync(GetProductImagesContainer(), stream, fileName, generateVariants: true, cancellationToken);

    public Task<string> UploadPosterBackgroundAsync(Stream stream, string fileName, CancellationToken cancellationToken = default)
        => UploadAsync(GetPosterBackgroundsContainer(), stream, fileName, generateVariants: false, cancellationToken);

    public Task<string> UploadStoreLogoAsync(Stream stream, string fileName, CancellationToken cancellationToken = default)
        => UploadAsync(GetProductImagesContainer(), stream, fileName, generateVariants: true, cancellationToken);

    public Task<string> UploadStoreBannerAsync(Stream stream, string fileName, CancellationToken cancellationToken = default)
        => UploadAsync(GetProductImagesContainer(), stream, fileName, generateVariants: true, cancellationToken);

    public async Task<bool> EnsureProductImageVariantsAsync(string imageUrl, CancellationToken cancellationToken = default)
    {
        if (!ImageVariantPaths.IsAzureBlobUrl(imageUrl) || ImageVariantPaths.IsAlreadyVariant(imageUrl))
            return false;

        if (!_options.IsConfigured)
            return false;

        if (!TryParseBlobName(imageUrl, out var blobName))
            return false;

        var container = GetProductImagesContainer();
        var original = container.GetBlobClient(blobName);
        if (!await original.ExistsAsync(cancellationToken))
            return false;

        var card = container.GetBlobClient(ImageVariantPaths.CardBlobName(blobName));
        var detail = container.GetBlobClient(ImageVariantPaths.DetailBlobName(blobName));
        var cardExists = await card.ExistsAsync(cancellationToken);
        var detailExists = await detail.ExistsAsync(cancellationToken);
        if (cardExists.Value && detailExists.Value)
            return true;

        await using var ms = new MemoryStream();
        await original.DownloadToAsync(ms, cancellationToken);
        var bytes = ms.ToArray();
        await UploadVariantsAsync(container, bytes, blobName, force: true, cancellationToken);
        return true;
    }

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

    private async Task<string> UploadAsync(
        BlobContainerClient container,
        Stream stream,
        string fileName,
        bool generateVariants,
        CancellationToken cancellationToken)
    {
        await container.CreateIfNotExistsAsync(PublicAccessType.Blob, cancellationToken: cancellationToken);

        await using var buffer = new MemoryStream();
        await stream.CopyToAsync(buffer, cancellationToken);
        var bytes = buffer.ToArray();

        var extension = Path.GetExtension(fileName);
        if (string.IsNullOrWhiteSpace(extension))
            extension = ".jpg";

        var id = Guid.NewGuid().ToString("N");
        var blobName = $"{id}{extension.ToLowerInvariant()}";
        var blob = container.GetBlobClient(blobName);
        var headers = new BlobHttpHeaders
        {
            ContentType = ResolveContentType(extension),
            CacheControl = "public, max-age=31536000, immutable"
        };

        await using (var upload = new MemoryStream(bytes, writable: false))
        {
            await blob.UploadAsync(upload, new BlobUploadOptions { HttpHeaders = headers }, cancellationToken);
        }

        if (generateVariants)
        {
            try
            {
                await UploadVariantsAsync(container, bytes, blobName, force: false, cancellationToken);
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Failed to generate image variants for {BlobName}", blobName);
            }
        }

        return blob.Uri.ToString();
    }

    private async Task UploadVariantsAsync(
        BlobContainerClient container,
        byte[] sourceBytes,
        string originalBlobName,
        bool force,
        CancellationToken cancellationToken)
    {
        await UploadOneVariantAsync(
            container,
            sourceBytes,
            ImageVariantPaths.CardBlobName(originalBlobName),
            ImageVariantPaths.CardMaxEdge,
            force,
            cancellationToken);
        await UploadOneVariantAsync(
            container,
            sourceBytes,
            ImageVariantPaths.DetailBlobName(originalBlobName),
            ImageVariantPaths.DetailMaxEdge,
            force,
            cancellationToken);
    }

    private static async Task UploadOneVariantAsync(
        BlobContainerClient container,
        byte[] sourceBytes,
        string variantBlobName,
        int maxEdge,
        bool force,
        CancellationToken cancellationToken)
    {
        var blob = container.GetBlobClient(variantBlobName);
        if (!force && await blob.ExistsAsync(cancellationToken))
            return;

        var (bytes, extension, contentType) = ImageVariantEncoder.EncodeVariant(sourceBytes, maxEdge);
        // Encoder may fall back to JPEG — keep blob name from convention (.webp) when WebP, else rename.
        var name = variantBlobName;
        if (!extension.Equals(".webp", StringComparison.OrdinalIgnoreCase)
            && name.EndsWith(".webp", StringComparison.OrdinalIgnoreCase))
        {
            name = Path.ChangeExtension(name, extension);
            blob = container.GetBlobClient(name);
        }

        var headers = new BlobHttpHeaders
        {
            ContentType = contentType,
            CacheControl = "public, max-age=31536000, immutable"
        };
        await using var upload = new MemoryStream(bytes, writable: false);
        await blob.UploadAsync(upload, new BlobUploadOptions { HttpHeaders = headers }, cancellationToken);
    }

    private bool TryParseBlobName(string imageUrl, out string blobName)
    {
        blobName = "";
        try
        {
            var uri = new Uri(imageUrl);
            var container = _options.ProductImagesContainer?.Trim('/') ?? "";
            var path = uri.AbsolutePath.TrimStart('/');
            // path: {container}/{blobName}
            if (!string.IsNullOrEmpty(container)
                && path.StartsWith(container + "/", StringComparison.OrdinalIgnoreCase))
            {
                blobName = path[(container.Length + 1)..];
                return !string.IsNullOrWhiteSpace(blobName);
            }

            var slash = path.IndexOf('/');
            if (slash > 0 && slash < path.Length - 1)
            {
                blobName = path[(slash + 1)..];
                return !string.IsNullOrWhiteSpace(blobName);
            }
        }
        catch (Exception ex)
        {
            _logger.LogDebug(ex, "Could not parse blob name from {ImageUrl}", imageUrl);
        }

        return false;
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
