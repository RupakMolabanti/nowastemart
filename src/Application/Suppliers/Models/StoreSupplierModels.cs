namespace Supermarket.Application.Suppliers.Models;

public sealed record StoreSupplierDto(Guid SupplierId, string Name);

public sealed record CreateStoreSupplierRequest(string Name);
