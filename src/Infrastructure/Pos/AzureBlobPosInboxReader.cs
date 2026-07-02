using Azure.Storage.Blobs;
using Azure.Storage.Blobs.Models;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Supermarket.Infrastructure.Storage;

namespace Supermarket.Infrastructure.Pos;

public sealed class AzureBlobPosInboxReader : IPosInboxReader
{
    private const string ProcessedPrefix = "processed/";
    private readonly BlobContainerClient _container;
    private readonly ILogger<AzureBlobPosInboxReader> _logger;

    public AzureBlobPosInboxReader(IOptions<AzureStorageOptions> options, ILogger<AzureBlobPosInboxReader> logger)
    {
        _logger = logger;
        if (!options.Value.IsConfigured)
            throw new InvalidOperationException("AzureStorage:ConnectionString is not configured.");

        var serviceClient = new BlobServiceClient(options.Value.ConnectionString);
        _container = serviceClient.GetBlobContainerClient(options.Value.PosInboxContainer);
    }

    public async Task<IReadOnlyList<PosInboxFile>> ListPendingSalesFilesAsync(CancellationToken cancellationToken = default)
    {
        await _container.CreateIfNotExistsAsync(cancellationToken: cancellationToken);

        var files = new List<PosInboxFile>();
        await foreach (var blob in _container.GetBlobsAsync(cancellationToken: cancellationToken))
        {
            if (blob.Name.StartsWith(ProcessedPrefix, StringComparison.OrdinalIgnoreCase))
                continue;

            var fileName = Path.GetFileName(blob.Name);
            if (!fileName.EndsWith("_sales.csv", StringComparison.OrdinalIgnoreCase))
                continue;

            var mapped = TryMapFile(fileName);
            if (mapped is null)
            {
                _logger.LogWarning("POS blob ignored, invalid store prefix: {Blob}", blob.Name);
                continue;
            }

            files.Add(mapped with { FileName = blob.Name });
        }

        return files;
    }

    public async Task<Stream> OpenReadAsync(PosInboxFile file, CancellationToken cancellationToken = default)
    {
        var blob = _container.GetBlobClient(file.FileName);
        var response = await blob.DownloadStreamingAsync(cancellationToken: cancellationToken);
        return response.Value.Content;
    }

    public async Task ArchiveAsync(PosInboxFile file, CancellationToken cancellationToken = default)
    {
        var source = _container.GetBlobClient(file.FileName);
        if (!await source.ExistsAsync(cancellationToken))
            return;

        var fileName = Path.GetFileName(file.FileName);
        var target = _container.GetBlobClient($"{ProcessedPrefix}{fileName}");
        await target.StartCopyFromUriAsync(source.Uri, cancellationToken: cancellationToken);
        await source.DeleteIfExistsAsync(cancellationToken: cancellationToken);
    }

    private static PosInboxFile? TryMapFile(string name)
    {
        var prefix = name.Split('_')[0];
        return Guid.TryParse(prefix, out var storeId) ? new PosInboxFile(name, storeId) : null;
    }
}
