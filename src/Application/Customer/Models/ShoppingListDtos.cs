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
    IReadOnlyList<ShoppingListOfferDto> OtherStores,
    Guid? InCartStoreId,
    string? InCartStoreName,
    int MatchCount);

public sealed record ShoppingListBasketLineDto(
    Guid ItemId,
    string ItemName,
    Guid ProductId,
    string ProductName,
    int Quantity,
    decimal Price,
    decimal LineTotal);

public sealed record ShoppingListStoreBasketDto(
    Guid StoreId,
    string StoreName,
    int ItemCount,
    int OpenItemCount,
    decimal Total,
    IReadOnlyList<string> Missing,
    IReadOnlyList<ShoppingListBasketLineDto> Lines);

public sealed record ShoppingListDto(
    IReadOnlyList<ShoppingListItemDto> Items,
    IReadOnlyList<ShoppingListStoreBasketDto> StoreBaskets);

public sealed record AddShoppingListItemRequest(string? Name, Guid? ProductId, int? Quantity);

public sealed record UpdateShoppingListItemRequest(string? Name, Guid? ProductId, int? Quantity, bool? IsChecked);

public sealed record ShopShoppingListLineRequest(Guid ItemId, Guid ProductId);

/// <summary>When <paramref name="Lines"/> is sent, exactly those previewed products are added.</summary>
public sealed record ShopShoppingListRequest(Guid StoreId, IReadOnlyList<ShopShoppingListLineRequest>? Lines = null);

public sealed record ShopShoppingListResultDto(
    CartDto? Cart,
    IReadOnlyList<string> Added,
    IReadOnlyList<string> Skipped,
    ShoppingListDto? List = null);
