using Supermarket.Domain.Enums;

namespace Supermarket.Application.Inventory.Models;

public sealed record ReceiveStockByBarcodeRequest(
    Guid StoreId,
    string Barcode,
    string Name,
    string? Sku,
    decimal UnitPrice,
    decimal UnitCostPrice,
    StockTaxType TaxType,
    int QuantityToAdd,
    DateOnly ExpiryDate,
    Guid? ProductId = null,
    string? LotNumber = null,
    string? SupplierName = null,
    string? InvoiceNumber = null,
    string? StockCode = null);

public sealed record ReceiveStockResult(
    Guid ProductId,
    Guid InventoryItemId,
    string Barcode,
    string Sku,
    string? StockCode,
    string Name,
    int PreviousOnHand,
    int AddedQuantity,
    int NewOnHand,
    DateOnly ExpiryDate,
    decimal DiscountPercent,
    decimal UnitCostPrice,
    decimal TotalCostPrice,
    StockTaxType TaxType);
