namespace Supermarket.Application.Customer.Models;

public sealed record ShoppingListOfferDto(
    Guid ProductId,
    string Name,
    Guid StoreId,
    string StoreName,
    decimal UnitPrice,
    decimal Price,
    int AvailableQuantity,
    bool InStock);

public sealed record ShoppingListSuggestionDto(
    string Name,
    ShoppingListOfferDto Best,
    IReadOnlyList<ShoppingListOfferDto> OtherStores);

public sealed record ShoppingListItemDto(
    Guid Id,
    string Name,
    int Quantity,
    bool IsChecked,
    Guid? ProductId,
    Guid? StoreId,
    string? StoreName,
    decimal? Price,
    bool InStock,
    int AvailableQuantity,
    ShoppingListOfferDto? Cheapest,
    IReadOnlyList<ShoppingListOfferDto> OtherStores);

public sealed record ShoppingListDto(IReadOnlyList<ShoppingListItemDto> Items);

public sealed record AddShoppingListItemRequest(string? Name, Guid? ProductId, int? Quantity);

public sealed record UpdateShoppingListItemRequest(string? Name, Guid? ProductId, int? Quantity, bool? IsChecked);

public sealed record ShopShoppingListRequest(Guid StoreId);

public sealed record ShopShoppingListResultDto(
    CartDto? Cart,
    IReadOnlyList<string> Added,
    IReadOnlyList<string> Skipped);
