namespace Supermarket.Application.Inventory.Interfaces;

public interface IInvoiceAiConvertService
{
    bool IsConfigured { get; }

    Task<InvoiceParseRawResult> ConvertAsync(
        string documentText,
        string? tablesJson,
        string? supplierName,
        string? ownerPrompt,
        CancellationToken cancellationToken = default);
}