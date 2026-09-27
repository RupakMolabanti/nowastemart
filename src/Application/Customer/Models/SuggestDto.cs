namespace Supermarket.Application.Customer.Models;

public sealed record SuggestProductDto(
    Guid ProductId,
    string Name,
    string? Category,
    string? Barcode,
    Guid StoreId,
    string StoreName);

public sealed record SuggestStoreDto(Guid StoreId, string Name, string? City);

public sealed record SuggestResultDto(
    IReadOnlyList<SuggestProductDto> Products,
    IReadOnlyList<SuggestStoreDto> Stores);
