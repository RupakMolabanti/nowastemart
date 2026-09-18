using Supermarket.Domain.Enums;

namespace Supermarket.Application.Inventory.Models;

/// <summary>
/// One historical purchase line for supplier suggestions. Does not change on-hand stock.
/// </summary>
public sealed record ImportBuyHistoryLineRequest(
    string Name,
    int Quantity,
    decimal UnitCostPrice,
    string? Barcode = null,
    string? Sku = null,
    string? StockCode = null,
    string? Category = null,
    decimal? UnitPrice = null,
    StockTaxType TaxType = StockTaxType.Gst,
    Guid? ProductId = null,
    bool CreateIfMissing = true,
    DateOnly? ExpiryDate = null,
    string? SupplierName = null,
    DateTime? ReceivedAtUtc = null);

/// <summary>
/// Bulk import of buy history (StockReceipts only) for Order-plan supplier suggestions.
/// Admins may target a store via <see cref="OwnerEmail"/> (e.g. absupermarket198@gmail.com).
/// </summary>
public sealed record ImportBuyHistoryBatchRequest(
    IReadOnlyList<ImportBuyHistoryLineRequest> Lines,
    Guid? StoreId = null,
    string? OwnerEmail = null,
    string? SupplierName = null,
    string? InvoiceNumber = null,
    DateTime? ReceivedAtUtc = null);

public sealed record ImportBuyHistoryBatchResult(
    Guid StoreId,
    string StoreName,
    int SavedLines,
    int CreatedProducts,
    IReadOnlyList<string> Errors);