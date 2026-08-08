using Supermarket.Application.Suppliers.Models;

namespace Supermarket.Application.Suppliers.Interfaces;

public interface IStoreSupplierService
{
    Task<IReadOnlyList<StoreSupplierDto>> ListAsync(Guid storeId, CancellationToken cancellationToken = default);

    Task<StoreSupplierDto> CreateAsync(Guid storeId, string name, CancellationToken cancellationToken = default);

    Task<StoreSupplierDto> UpdateInvoiceReadPromptAsync(
        Guid storeId,
        Guid supplierId,
        string? invoiceReadPrompt,
        CancellationToken cancellationToken = default);

    Task<string?> GetInvoiceReadPromptByNameAsync(
        Guid storeId,
        string? supplierName,
        CancellationToken cancellationToken = default);
}
