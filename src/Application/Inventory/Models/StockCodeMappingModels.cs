namespace Supermarket.Application.Inventory.Models;

public sealed record StockCodeMappingLine(string StockCode, string ProductName);

public sealed record ApplyStockCodeMappingRequest(
    Guid StoreId,
    IReadOnlyList<StockCodeMappingLine> Lines);

public sealed record StockCodeMappingResult(
    int Updated,
    int NotFound,
    int Skipped,
    IReadOnlyList<string> Errors);
