namespace Supermarket.Application.Pos.Models;

public sealed record PosSalesUploadResult(
    int ImportedRows,
    int FailedRows,
    IReadOnlyList<string> Errors,
    int SkippedOutOfRange = 0,
    int ReplacedExistingRows = 0,
    int ImportedUnmappedSku = 0,
    IReadOnlyList<string>? Warnings = null);