namespace Supermarket.Application.Pos.Models;

public sealed record PosInboxSyncResult(int ProcessedFiles, int ImportedRows, int FailedRows);