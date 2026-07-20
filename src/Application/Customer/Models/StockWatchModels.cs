namespace Supermarket.Application.Customer.Models;

public sealed record StockWatchDto(
    Guid WatchId,
    Guid ProductId,
    Guid StoreId,
    string ProductName,
    string StoreName,
    string? ImageUrl,
    DateTime CreatedAtUtc);

public sealed record StockWatchListDto(IReadOnlyList<StockWatchDto> Items);
