using Supermarket.Application.Common.Models;
using Supermarket.Application.Customer.Models;

namespace Supermarket.Application.Customer.Interfaces;

public interface ICustomerCatalogService
{
    Task<PagedResult<DiscountProductDto>> GetHomeDiscountsAsync(int page, int pageSize, CancellationToken cancellationToken = default);
    Task<PagedResult<DiscountProductDto>> GetDealsAsync(int page, int pageSize, CancellationToken cancellationToken = default);
    Task<PagedResult<DiscountProductDto>> GetImperfectSaleAsync(int page, int pageSize, CancellationToken cancellationToken = default);
    Task<PagedResult<DiscountProductDto>> GetStoreProductsAsync(
        Guid storeId,
        int page,
        int pageSize,
        IReadOnlyList<Guid>? productIds = null,
        string? query = null,
        string? category = null,
        CancellationToken cancellationToken = default);
    Task<PagedResult<DiscountProductDto>> SearchProductsAsync(
        string query,
        int page,
        int pageSize,
        string? category = null,
        CancellationToken cancellationToken = default);
    Task<IReadOnlyList<CategoryDto>> GetCategoriesAsync(CancellationToken cancellationToken = default);
    Task<ProductDetailsDto?> GetProductDetailsAsync(Guid productId, CancellationToken cancellationToken = default);
    Task<IReadOnlyList<StoreDto>> GetNearbyStoresAsync(double latitude, double longitude, double radiusKm, CancellationToken cancellationToken = default);
    Task<IReadOnlyList<StoreDto>> SearchStoresAsync(string query, CancellationToken cancellationToken = default);
    Task<SuggestResultDto> SuggestAsync(
        string query,
        string mode,
        int limit,
        Guid? storeId = null,
        CancellationToken cancellationToken = default);
    Task<StoreDto?> GetStoreDetailsAsync(Guid storeId, CancellationToken cancellationToken = default);
    Task<AiChatResponse> AskAssistantAsync(string message, CancellationToken cancellationToken = default);
}