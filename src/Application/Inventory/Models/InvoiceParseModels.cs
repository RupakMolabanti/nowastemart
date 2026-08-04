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
    /// <summary>exact | best_match | unmatched (legacy "matched" treated as exact by clients).</summary>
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
    DateOnly? ExpiryDate = null);
