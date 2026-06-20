namespace Supermarket.Application.Analytics.Models;

public sealed record OrderSuggestionLine(
    string ProductLabel,
    string? Sku,
    int UnitsSoldInPeriod,
    int? StockOnHand,
    int SuggestedOrderQty,
    string Reason,
    string? Barcode = null,
    string? SuggestedSupplier = null,
    decimal? SuggestedUnitCost = null,
    string? SupplierReason = null);
