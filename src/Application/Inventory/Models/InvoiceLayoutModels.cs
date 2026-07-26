namespace Supermarket.Application.Inventory.Models;

public sealed record InvoiceLayoutTableDto(
    int Index,
    int RowCount,
    int ColumnCount,
    IReadOnlyList<IReadOnlyList<string>> Cells);

public sealed record InvoiceLayoutExtractResult(
    bool OcrConfigured,
    string? FileName,
    string? RawTextPreview,
    IReadOnlyList<InvoiceLayoutTableDto> Tables,
    IReadOnlyList<string> Warnings,
    /// <summary>Best-effort guesses for the largest table (may be -1 if unknown).</summary>
    InvoiceLayoutColumnGuess? SuggestedMapping);

public sealed record InvoiceLayoutColumnGuess(
    int TableIndex,
    int HeaderRowIndex,
    int NameCol,
    int QtyCol,
    int? UnitCostCol,
    int? LineTotalCol);

public sealed record InvoiceLayoutApplyRequest(
    IReadOnlyList<IReadOnlyList<string>> Cells,
    int HeaderRowIndex,
    int NameCol,
    int QtyCol,
    int? UnitCostCol,
    int? LineTotalCol,
    string? SupplierName);
