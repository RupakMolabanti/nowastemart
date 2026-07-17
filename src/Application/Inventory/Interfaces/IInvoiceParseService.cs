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
}
