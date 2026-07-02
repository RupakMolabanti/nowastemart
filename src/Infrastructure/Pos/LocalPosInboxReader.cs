using Microsoft.Extensions.Options;

namespace Supermarket.Infrastructure.Pos;

public sealed class LocalPosInboxReader : IPosInboxReader
{
    private readonly PosSyncOptions _options;

    public LocalPosInboxReader(IOptions<PosSyncOptions> options)
    {
        _options = options.Value;
    }

    public Task<IReadOnlyList<PosInboxFile>> ListPendingSalesFilesAsync(CancellationToken cancellationToken = default)
    {
        var dir = _options.InboxDirectory;
        if (!Directory.Exists(dir))
            return Task.FromResult<IReadOnlyList<PosInboxFile>>([]);

        var files = Directory.GetFiles(dir, "*_sales.csv")
            .Select(path => TryMapFile(Path.GetFileName(path)))
            .Where(f => f is not null)
            .Cast<PosInboxFile>()
            .ToList();

        return Task.FromResult<IReadOnlyList<PosInboxFile>>(files);
    }

    public Task<Stream> OpenReadAsync(PosInboxFile file, CancellationToken cancellationToken = default)
    {
        var path = Path.Combine(_options.InboxDirectory, file.FileName);
        Stream stream = File.OpenRead(path);
        return Task.FromResult(stream);
    }

    public Task ArchiveAsync(PosInboxFile file, CancellationToken cancellationToken = default)
    {
        var source = Path.Combine(_options.InboxDirectory, file.FileName);
        var archiveDir = Path.Combine(_options.InboxDirectory, "processed");
        Directory.CreateDirectory(archiveDir);
        var target = Path.Combine(archiveDir, file.FileName);
        if (File.Exists(target))
            File.Delete(target);
        File.Move(source, target);
        return Task.CompletedTask;
    }

    private static PosInboxFile? TryMapFile(string name)
    {
        var prefix = name.Split('_')[0];
        return Guid.TryParse(prefix, out var storeId) ? new PosInboxFile(name, storeId) : null;
    }
}
