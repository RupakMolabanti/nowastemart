using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Application.Customer.Interfaces;
using Supermarket.Application.Customer.Models;
using Supermarket.Application.Orders.Interfaces;
using Supermarket.Application.Orders.Models;
using Supermarket.Application.Payments.Interfaces;
using Supermarket.Application.Payments.Models;
using Supermarket.Domain.Enums;

namespace Supermarket.Api.Controllers;

public sealed record AddToCartRequest(Guid ProductId, int Quantity);
public sealed record UpdateCartItemRequest(Guid ProductId, int Quantity);
public sealed record WishlistAddRequest(Guid ProductId);

[ApiController]
[Route("api/[controller]")]
[Authorize(Roles = "Customer,Owner,Admin")]
public sealed class CustomerController : ControllerBase
{
    private readonly ICustomerCatalogService _service;
    private readonly ICustomerCommerceService _commerce;
    private readonly IOrderService _orders;
    private readonly IPaymentService _payments;
    private readonly ICurrentUser _currentUser;

    public CustomerController(
        ICustomerCatalogService service,
        ICustomerCommerceService commerce,
        IOrderService orders,
        IPaymentService payments,
        ICurrentUser currentUser)
    {
        _service = service;
        _commerce = commerce;
        _orders = orders;
        _payments = payments;
        _currentUser = currentUser;
    }

    [HttpGet("home")]
    public async Task<IActionResult> Home([FromQuery] int page = 1, [FromQuery] int pageSize = 20, CancellationToken cancellationToken = default)
        => Ok(await _service.GetHomeDiscountsAsync(page, pageSize, cancellationToken));

    [HttpGet("imperfect-sale")]
    public async Task<IActionResult> ImperfectSale([FromQuery] int page = 1, [FromQuery] int pageSize = 20, CancellationToken cancellationToken = default)
        => Ok(await _service.GetImperfectSaleAsync(page, pageSize, cancellationToken));

    [HttpGet("search")]
    public async Task<IActionResult> Search([FromQuery] string q, [FromQuery] int page = 1, [FromQuery] int pageSize = 20, CancellationToken cancellationToken = default)
        => Ok(await _service.SearchProductsAsync(q, page, pageSize, cancellationToken));

    [HttpGet("products/{productId:guid}")]
    public async Task<IActionResult> ProductDetails(Guid productId, CancellationToken cancellationToken)
    {
        var details = await _service.GetProductDetailsAsync(productId, cancellationToken);
        return details is null ? NotFound() : Ok(details);
    }

    [HttpGet("nearby-stores")]
    public async Task<IActionResult> NearbyStores([FromQuery] double latitude, [FromQuery] double longitude, [FromQuery] double radiusKm = 10, CancellationToken cancellationToken = default)
        => Ok(await _service.GetNearbyStoresAsync(latitude, longitude, radiusKm, cancellationToken));

    [HttpPost("ai-chat")]
    public async Task<ActionResult<AiChatResponse>> AiChat([FromBody] AiChatRequest request, CancellationToken cancellationToken)
        => Ok(await _service.AskAssistantAsync(request.Message, cancellationToken));

    // In-store pickup intent: cart + wishlist + schedule visit (no online payment).

    [Authorize(Roles = "Customer")]
    [HttpPost("cart/items")]
    public async Task<ActionResult<CartDto>> AddToCart([FromBody] AddToCartRequest request, CancellationToken cancellationToken)
        => Ok(await _commerce.AddToCartAsync(request.ProductId, request.Quantity, cancellationToken));

    [Authorize(Roles = "Customer")]
    [HttpPut("cart/items")]
    public async Task<ActionResult<CartDto>> UpdateCartItem([FromBody] UpdateCartItemRequest request, CancellationToken cancellationToken)
        => Ok(await _commerce.UpdateCartItemAsync(request.ProductId, request.Quantity, cancellationToken));

    [Authorize(Roles = "Customer")]
    [HttpDelete("cart/items/{productId:guid}")]
    public async Task<ActionResult<CartDto>> RemoveFromCart([FromRoute] Guid productId, CancellationToken cancellationToken)
        => Ok(await _commerce.RemoveFromCartAsync(productId, cancellationToken));

    [Authorize(Roles = "Customer")]
    [HttpGet("cart")]
    public async Task<ActionResult<CartDto>> GetCart([FromQuery] Guid storeId, CancellationToken cancellationToken)
    {
        var cart = await _commerce.GetActiveCartAsync(storeId, cancellationToken);
        return cart is null ? NotFound() : Ok(cart);
    }

    [Authorize(Roles = "Customer")]
    [HttpPost("wishlist/items")]
    public async Task<ActionResult<WishlistDto>> AddToWishlist([FromBody] WishlistAddRequest request, CancellationToken cancellationToken)
        => Ok(await _commerce.AddToWishlistAsync(request.ProductId, cancellationToken));

    [Authorize(Roles = "Customer")]
    [HttpDelete("wishlist/items/{productId:guid}")]
    public async Task<ActionResult<WishlistDto>> RemoveFromWishlist([FromRoute] Guid productId, CancellationToken cancellationToken)
        => Ok(await _commerce.RemoveFromWishlistAsync(productId, cancellationToken));

    [Authorize(Roles = "Customer")]
    [HttpGet("wishlist")]
    public async Task<ActionResult<WishlistDto>> GetWishlist(CancellationToken cancellationToken)
        => Ok(await _commerce.GetWishlistAsync(cancellationToken));

    [Authorize(Roles = "Customer")]
    [HttpPost("cart/schedule-pickup")]
    public async Task<ActionResult<PickupVisitDto>> SchedulePickup(
        [FromBody] SchedulePickupRequest request,
        CancellationToken cancellationToken)
        => Ok(await _commerce.SchedulePickupAsync(
            request.StoreId,
            request.PlannedPickupAtUtc,
            request.Notes,
            cancellationToken));

    [Authorize(Roles = "Customer")]
    [HttpGet("pickup-visits")]
    public async Task<ActionResult<IReadOnlyList<PickupVisitDto>>> MyPickupVisits(CancellationToken cancellationToken)
        => Ok(await _commerce.GetMyPickupVisitsAsync(cancellationToken));

    [Authorize(Roles = "Customer")]
    [HttpGet("fulfillment-options")]
    public async Task<ActionResult<FulfillmentOptionsDto>> FulfillmentOptions(
        [FromQuery] Guid storeId,
        CancellationToken cancellationToken)
        => Ok(await _orders.GetFulfillmentOptionsAsync(storeId, cancellationToken));

    [Authorize(Roles = "Customer")]
    [HttpPost("orders")]
    public async Task<ActionResult<CustomerOrderDto>> PlaceOrder(
        [FromBody] PlaceOrderRequest request,
        CancellationToken cancellationToken)
        => Ok(await _orders.PlaceOrderAsync(request, cancellationToken));

    [Authorize(Roles = "Customer")]
    [HttpGet("orders")]
    public async Task<ActionResult<IReadOnlyList<CustomerOrderDto>>> MyOrders(CancellationToken cancellationToken)
        => Ok(await _orders.GetMyOrdersAsync(cancellationToken));

    [Authorize(Roles = "Customer")]
    [HttpGet("orders/{orderId:guid}")]
    public async Task<ActionResult<CustomerOrderDto>> GetOrder(Guid orderId, CancellationToken cancellationToken)
        => Ok(await _orders.GetMyOrderAsync(orderId, cancellationToken));

    [Authorize(Roles = "Customer")]
    [HttpPost("orders/{orderId:guid}/checkout")]
    public async Task<ActionResult<OrderCheckoutDto>> CreateOrderCheckout(
        Guid orderId,
        [FromBody] CreateOrderCheckoutRequest? request,
        CancellationToken cancellationToken)
    {
        if (_currentUser.Role != UserRole.Customer)
            return Forbid();

        var checkout = await _payments.CreateOrderCheckoutAsync(
            orderId,
            _currentUser.UserId,
            request?.SuccessUrl,
            request?.CancelUrl,
            cancellationToken);

        return Ok(checkout);
    }
}
