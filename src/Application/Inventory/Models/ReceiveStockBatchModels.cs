using Supermarket.Domain.Enums;

namespace Supermarket.Application.Inventory.Models;

public sealed record ReceiveStockBatchLineRequest(
    string Barcode,
    string Name,
    string? Sku,
    string? Category,
    decimal UnitPrice,
    decimal UnitCostPrice,
    StockTaxType TaxType,
    int QuantityToAdd,
    DateOnly ExpiryDate,
    Guid? ProductId = null,
    bool CreateIfMissing = false,
    string? SupplierName = null,
    string? StockCode = null,
    string? SupplierCode = null);

public sealed record ReceiveStockBatchRequest(
    Guid StoreId,
    IReadOnlyList<ReceiveStockBatchLineRequest> Lines,
    string? SupplierName = null,
    string? InvoiceNumber = null);

public sealed record ReceiveStockBatchResult(
    int SavedLines,
    IReadOnlyList<ReceiveStockResult> Results,
    IReadOnlyList<string> Errors,
    DateTime? WooCommerceSyncPausedUntilUtc = null);
