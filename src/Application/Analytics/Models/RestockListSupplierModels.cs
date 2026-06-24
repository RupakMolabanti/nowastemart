namespace Supermarket.Application.Analytics.Models;

public sealed record RestockListSupplierLineRequest(Guid ProductId, int Quantity);

public sealed record RestockListSupplierRequest(IReadOnlyList<RestockListSupplierLineRequest> Lines);

public sealed record RestockListSupplierLineBreakdownDto(
    Guid ProductId,
    string ProductLabel,
    int Quantity,
    decimal UnitCost,
    decimal LineTotal);

public sealed record RestockListSupplierQuoteDto(
    string SupplierName,
    int LinesCovered,
    int TotalLines,
    decimal EstimatedTotalCost,
    bool CoversFullList,
    IReadOnlyList<RestockListSupplierLineBreakdownDto> Lines,
    IReadOnlyList<string> MissingProductLabels);

public sealed record RestockListSupplierResponse(
    string? RecommendedSupplierName,
    decimal? RecommendedTotalCost,
    string Summary,
    IReadOnlyList<RestockListSupplierQuoteDto> Quotes);
