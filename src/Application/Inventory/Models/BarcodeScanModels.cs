using Supermarket.Domain.Enums;

namespace Supermarket.Application.Inventory.Models;

public sealed record ExternalBarcodeMetadata(
    string Barcode,
    string Name,
    string? Brand,
    string? Category,
    string? ImageUrl,
    string Provider);

public sealed record BarcodeScanResult(
    string Source,
    string Barcode,
    OwnerProductDto? Product,
    ExternalBarcodeMetadata? External,
    string? Message,
    IReadOnlyList<OwnerProductDto>? SimilarCatalogProducts = null);

public sealed record CreateProductFromBarcodeRequest(
    Guid StoreId,
    string Barcode,
    string Name,
    string? Category,
    decimal UnitPrice,
    decimal UnitCostPrice,
    StockTaxType TaxType,
    string? Sku,
    int QuantityToAdd = 0,
    DateOnly? ExpiryDate = null,
    Guid? LinkToProductId = null,
    string? SupplierName = null,
    string? InvoiceNumber = null,
    string? StockCode = null);
