namespace Supermarket.Infrastructure.Pos;

public interface IPosInboxReader
{
    Task<IReadOnlyList<PosInboxFile>> ListPendingSalesFilesAsync(CancellationToken cancellationToken = default);
    Task<Stream> OpenReadAsync(PosInboxFile file, CancellationToken cancellationToken = default);
    Task ArchiveAsync(PosInboxFile file, CancellationToken cancellationToken = default);
}

public sealed record PosInboxFile(string FileName, Guid StoreId);
