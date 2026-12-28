using Supermarket.Application.Delivery.Interfaces;
using Supermarket.Application.Orders.Models;
using Supermarket.Domain.Enums;

namespace Supermarket.Application.Orders.Interfaces;

public interface IOrderService
{
    Task<FulfillmentOptionsDto> GetFulfillmentOptionsAsync(
        Guid storeId,
        double? deliveryLatitude = null,
        double? deliveryLongitude = null,
        CancellationToken cancellationToken = default,
        DoorDashDropoffHint? dropoff = null,
        bool quoteDoorDash = true,
        Guid? groupOrderId = null);

    Task<CustomerOrderDto> PlaceOrderAsync(
        PlaceOrderRequest request,
        CancellationToken cancellationToken = default);

    Task<IReadOnlyList<CustomerOrderDto>> GetMyOrdersAsync(
        CancellationToken cancellationToken = default);

    Task<CustomerSpendingDto> GetMySpendingAsync(
        DateTime? placedFromUtc,
        DateTime? placedToUtcExclusive,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// Puts unpaid online orders back in the cart when the cart is empty, so a cancelled payment does not become an order.
    /// </summary>
    Task ReturnUnpaidOnlineOrdersToCartAsync(
        Guid? storeId,
        CancellationToken cancellationToken = default);

    Task<CustomerOrderDto> GetMyOrderAsync(
        Guid orderId,
        CancellationToken cancellationToken = default);

    Task<CustomerOrderDto> CancelMyOrderAsync(
        Guid orderId,
        CancellationToken cancellationToken = default);

    Task<CustomerOrderDto> RequestReturnAsync(
        Guid orderId,
        RequestOrderReturnRequest request,
        CancellationToken cancellationToken = default);

    Task<IReadOnlyList<OwnerReturnRequestDto>> ListPendingReturnsAsync(
        Guid storeId,
        CancellationToken cancellationToken = default);

    Task<OwnerReturnRequestDto> ApproveReturnAsync(
        Guid returnRequestId,
        ReviewReturnRequest request,
        CancellationToken cancellationToken = default);

    Task<OwnerReturnRequestDto> RejectReturnAsync(
        Guid returnRequestId,
        ReviewReturnRequest request,
        CancellationToken cancellationToken = default);

    Task<IReadOnlyList<OwnerOrderDto>> ListForStoreAsync(
        Guid storeId,
        FulfillmentType? fulfillmentType = null,
        OrderStatus? status = null,
        CancellationToken cancellationToken = default);

    Task<IReadOnlyList<Guid>> ListOpenOrderIdsForStoreAsync(
        Guid storeId,
        CancellationToken cancellationToken = default);

    Task<OwnerOrderDto> UpdateStatusAsync(
        Guid orderId,
        UpdateOrderStatusRequest request,
        CancellationToken cancellationToken = default);

    Task<OwnerOrderDto> MarkPaymentReceivedAsync(
        Guid orderId,
        MarkOrderPaymentRequest request,
        CancellationToken cancellationToken = default);

    Task<OwnerOrderDto> MarkUnavailableAsync(
        Guid orderId,
        MarkOrderUnavailableRequest request,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// Emails / notifies the store owner after online payment succeeds (click &amp; collect and delivery).
    /// </summary>
    Task NotifyStoreOfPaidOrderAsync(
        Guid orderId,
        CancellationToken cancellationToken = default);
}
