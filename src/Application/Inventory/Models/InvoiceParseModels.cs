namespace Supermarket.Application.Inventory.Models;

public sealed record InvoiceParseResult(
    string SupplierHint,
    string? InvoiceNumber,
    string? InvoiceDate,
    string ParserUsed,
    IReadOnlyList<InvoiceParseLineDto> Lines,
    IReadOnlyList<string> Warnings);

public sealed record InvoiceParseLineDto(
    string RawName,
    string CleanedName,
    string? SupplierCode,
    string? UnitType,
    int UnitsPerCarton,
    int CartonsOrdered,
    int CartonsReceived,
    int ReceivedUnits,
    decimal CartonPrice,
    decimal UnitCost,
    decimal LineTotal,
    bool IsFree,
    /// <summary>exact | possible_match | unmatched. possible_match is a suggestion only; legacy best_match is treated the same by clients.</summary>
    string MatchStatus,
    Guid? MatchedProductId,
    string? MatchedProductName,
    string? MatchedBarcode,
    string? MatchedStockCode,
    string? MatchedSku,
    string? MatchedCategory,
    decimal? MatchedUnitPrice,
    int? MatchedStockOnHand,
    /// <summary>Restock tax: "Gst" or "GstFree". Null when the invoice did not state tax.</summary>
    string? TaxType = null,
    /// <summary>Line GST/tax dollars when printed on the invoice. Null when not stated.</summary>
    decimal? TaxAmount = null,
    /// <summary>Best-before / expiry when present on the invoice.</summary>
    DateOnly? ExpiryDate = null,
    /// <summary>Barcode read from the invoice, when printed.</summary>
    string? Barcode = null,
    Guid? SuggestedProductId = null,
    string? SuggestedProductName = null,
    string? SuggestedBarcode = null,
    string? SuggestedStockCode = null,
    string? SuggestedSku = null,
    string? SuggestedCategory = null,
    decimal? SuggestedUnitPrice = null,
    int? SuggestedStockOnHand = null,
    /// <summary>Quantity as printed on the invoice, before the amount check.</summary>
    decimal? PrintedQuantity = null,
    /// <summary>Why this receive quantity and unit cost were chosen.</summary>
    string? QuantityReason = null,
    /// <summary>True when the owner should check quantity and cost before saving.</summary>
    bool NeedsReview = false);
