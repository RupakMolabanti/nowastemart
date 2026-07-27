using Supermarket.Application.Inventory.Models;

namespace Supermarket.Application.Inventory.Interfaces;

public interface IInvoiceParseService
{
    Task<InvoiceParseResult> ParseAsync(
        Guid storeId,
        Stream pdfStream,
        string? fileName,
        string? supplierName,
        CancellationToken cancellationToken = default);

    Task<InvoiceLayoutExtractResult> ExtractLayoutAsync(
        Guid storeId,
        Stream documentStream,
        string? fileName,
        string? supplierName = null,
        CancellationToken cancellationToken = default);

    Task<InvoiceParseResult> ApplyLayoutAsync(
        Guid storeId,
        InvoiceLayoutApplyRequest request,
        CancellationToken cancellationToken = default);
}
