using Supermarket.Application.Customer.Models;

namespace Supermarket.Application.Customer.Interfaces;

public interface ICustomerCommerceService
{
    Task<CartDto> AddToCartAsync(Guid productId, int quantity, CancellationToken cancellationToken = default);
    Task<CartDto> UpdateCartItemAsync(Guid productId, int quantity, CancellationToken cancellationToken = default);
    Task<CartDto> RemoveFromCartAsync(Guid productId, CancellationToken cancellationToken = default);

    Task<CartDto?> GetActiveCartAsync(
        Guid storeId,
        CancellationToken cancellationToken = default,
        bool recoverUnpaidOrders = true);

    Task<WishlistDto> AddToWishlistAsync(Guid productId, CancellationToken cancellationToken = default);
    Task<WishlistDto> RemoveFromWishlistAsync(Guid productId, CancellationToken cancellationToken = default);
    Task<WishlistDto> GetWishlistAsync(CancellationToken cancellationToken = default);

    Task<PickupVisitDto> SchedulePickupAsync(
        Guid storeId,
        DateTime plannedPickupAtUtc,
        string? notes = null,
        CancellationToken cancellationToken = default);

    Task<IReadOnlyList<PickupVisitDto>> GetMyPickupVisitsAsync(CancellationToken cancellationToken = default);
}
