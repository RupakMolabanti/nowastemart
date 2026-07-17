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
    string MatchStatus,
    Guid? MatchedProductId,
    string? MatchedProductName,
    string? MatchedBarcode,
    string? MatchedStockCode,
    string? MatchedSku,
    string? MatchedCategory,
    decimal? MatchedUnitPrice,
    int? MatchedStockOnHand);
