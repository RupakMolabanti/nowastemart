namespace Supermarket.Application.Inventory.Interfaces;

public interface IInvoiceLayoutOcrService
{
    bool IsConfigured { get; }

    Task<InvoiceLayoutOcrRawResult> ExtractTablesAsync(
        Stream documentStream,
        string? fileName,
        CancellationToken cancellationToken = default);
}

public sealed record InvoiceLayoutOcrRawResult(
    string RawText,
    IReadOnlyList<InvoiceLayoutOcrTable> Tables);

public sealed record InvoiceLayoutOcrTable(
    int RowCount,
    int ColumnCount,
    /// <summary>Row-major cells: Cells[row][col].</summary>
    IReadOnlyList<IReadOnlyList<string>> Cells);
