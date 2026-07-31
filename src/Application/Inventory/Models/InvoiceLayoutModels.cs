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
    /// <summary>Best-effort guess for the largest table (may be -1 if unknown).</summary>
    InvoiceLayoutColumnGuess? SuggestedMapping,
    /// <summary>Dedicated/generic parser that matched OCR (or PDF) text, if any.</summary>
    string? DetectedParserName = null,
    /// <summary>Line count from that parser preview (null when no parser matched).</summary>
    int? ParserLineCount = null);

public sealed record InvoiceLayoutColumnGuess(
    int TableIndex,
    int HeaderRowIndex,
    int NameCol,
    int QtyCol,
    int? UnitCostCol,
    int? LineTotalCol,
    int? TaxCol = null,
    int? TaxAmountCol = null,
    int? ExpiryCol = null);

public sealed record InvoiceLayoutApplyRequest(
    IReadOnlyList<IReadOnlyList<string>> Cells,
    int HeaderRowIndex,
    int NameCol,
    int QtyCol,
    int? UnitCostCol,
    int? LineTotalCol,
    string? SupplierName,
    int? TaxCol = null,
    int? TaxAmountCol = null,
    int? ExpiryCol = null);