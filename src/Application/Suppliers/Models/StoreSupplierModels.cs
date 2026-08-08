namespace Supermarket.Application.Suppliers.Models;

public sealed record StoreSupplierDto(
    Guid SupplierId,
    string Name,
    string? InvoiceReadPrompt = null);

public sealed record CreateStoreSupplierRequest(string Name);

public sealed record UpdateStoreSupplierInvoicePromptRequest(string? InvoiceReadPrompt);
