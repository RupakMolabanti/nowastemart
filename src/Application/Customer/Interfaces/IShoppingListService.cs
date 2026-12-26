using Supermarket.Application.Customer.Models;

namespace Supermarket.Application.Customer.Interfaces;

public interface IShoppingListService
{
    Task<ShoppingListDto> GetAsync(CancellationToken cancellationToken = default);
    Task<IReadOnlyList<ShoppingListSuggestionDto>> SuggestAsync(string query, CancellationToken cancellationToken = default);
    Task<ShoppingListDto> AddAsync(AddShoppingListItemRequest request, CancellationToken cancellationToken = default);
    Task<ShoppingListDto> UpdateAsync(Guid itemId, UpdateShoppingListItemRequest request, CancellationToken cancellationToken = default);
    Task<ShoppingListDto> RemoveAsync(Guid itemId, CancellationToken cancellationToken = default);
    Task<ShoppingListDto> ClearCheckedAsync(CancellationToken cancellationToken = default);
    Task<ShoppingListDto> UncheckAllAsync(CancellationToken cancellationToken = default);
    Task<ShopShoppingListResultDto> ShopAsync(ShopShoppingListRequest request, CancellationToken cancellationToken = default);
}
