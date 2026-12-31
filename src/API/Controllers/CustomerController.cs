using System.Globalization;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Application.Customer.Interfaces;
using Supermarket.Application.Groups.Interfaces;
using Supermarket.Application.Groups.Models;
using Supermarket.Application.Customer.Models;
using Supermarket.Application.Enquiries.Interfaces;
using Supermarket.Application.Enquiries.Models;
using Supermarket.Application.Notifications.Interfaces;
using Supermarket.Application.Delivery.Interfaces;
using Supermarket.Application.Orders.Interfaces;
using Supermarket.Application.Orders.Models;
using Supermarket.Application.Payments.Interfaces;
using Supermarket.Application.Payments.Models;
using Supermarket.Application.Wallet.Interfaces;
using Supermarket.Application.Wallet.Models;
using Supermarket.Application.Banners.Interfaces;
using Supermarket.Application.Banners.Models;
using Supermarket.Domain.Enums;
using Supermarket.Infrastructure.Inventory;

namespace Supermarket.Api.Controllers;

public sealed record AddToCartRequest(Guid ProductId, int Quantity);
public sealed record UpdateCartItemRequest(Guid ProductId, int Quantity);
public sealed record WishlistAddRequest(Guid ProductId);
public sealed record StockWatchRequest(Guid ProductId);
public sealed record RegisterPushTokenRequest(string ExpoPushToken, string? Platform);
public sealed record DealReminderPreferenceRequest(bool Enabled);
public sealed record CreateGroupRequest(string Name);
public sealed record RenameGroupRequest(string Name);
public sealed record GroupInviteEnabledRequest(bool Enabled);
public sealed record AddGroupItemRequest(Guid ProductId, int Quantity);
public sealed record UpdateGroupItemRequest(int Quantity);
public sealed record SetGroupPayerRequest(Guid? MemberUserId);

[ApiController]
[Route("api/[controller]")]
[Authorize(Roles = "Customer,Owner,Admin")]
public sealed class CustomerController : ControllerBase
{
    private readonly ICustomerCatalogService _service;
    private readonly ICustomerCommerceService _commerce;
    private readonly IShoppingListService _shoppingList;
    private readonly ICustomerAddressService _addresses;
    private readonly IStockWatchService _stockWatches;
    private readonly IImperfectSaleWatchService _imperfectSaleWatches;
    private readonly IStoreEnquiryService _enquiries;
    private readonly IOrderService _orders;
    private readonly IPaymentService _payments;
    private readonly ICustomerPushService _customerPush;
    private readonly ICustomerDealReminderService _dealReminders;
    private readonly IGroupOrderService _groups;
    private readonly ICustomerWalletService _wallet;
    private readonly IStoreBannerService _banners;
    private readonly ICurrentUser _currentUser;
    private readonly IImageStorageService _imageStorage;

    private static readonly HashSet<string> AllowedReturnImageTypes = new(StringComparer.OrdinalIgnoreCase)
    {
        "image/jpeg", "image/jpg", "image/png", "image/webp", "image/gif"
    };

    public CustomerController(
        ICustomerCatalogService service,
        ICustomerCommerceService commerce,
        IShoppingListService shoppingList,
        ICustomerAddressService addresses,
        IStockWatchService stockWatches,
        IImperfectSaleWatchService imperfectSaleWatches,
        IStoreEnquiryService enquiries,
        IOrderService orders,
        IPaymentService payments,
        ICustomerPushService customerPush,
        ICustomerDealReminderService dealReminders,
        IGroupOrderService groups,
        ICustomerWalletService wallet,
        IStoreBannerService banners,
        ICurrentUser currentUser,
        IImageStorageService imageStorage)
    {
        _service = service;
        _commerce = commerce;
        _shoppingList = shoppingList;
        _addresses = addresses;
        _stockWatches = stockWatches;
        _imperfectSaleWatches = imperfectSaleWatches;
        _enquiries = enquiries;
        _orders = orders;
        _payments = payments;
        _customerPush = customerPush;
        _dealReminders = dealReminders;
        _groups = groups;
        _wallet = wallet;
        _banners = banners;
        _currentUser = currentUser;
        _imageStorage = imageStorage;
    }

    [AllowAnonymous]
    [HttpGet("home")]
    public async Task<IActionResult> Home([FromQuery] int page = 1, [FromQuery] int pageSize = 20, CancellationToken cancellationToken = default)
        => Ok(await _service.GetHomeDiscountsAsync(page, pageSize, cancellationToken));

    [AllowAnonymous]
    [HttpGet("deals")]
    public async Task<IActionResult> Deals([FromQuery] int page = 1, [FromQuery] int pageSize = 20, CancellationToken cancellationToken = default)
        => Ok(await _service.GetDealsAsync(page, pageSize, cancellationToken));

    [AllowAnonymous]
    [HttpGet("banners")]
    public async Task<ActionResult<IReadOnlyList<StoreBannerDto>>> Banners(CancellationToken cancellationToken)
        => Ok(await _banners.ListActiveForCustomersAsync(cancellationToken));

    [AllowAnonymous]
    [HttpGet("imperfect-sale")]
    public async Task<IActionResult> ImperfectSale([FromQuery] int page = 1, [FromQuery] int pageSize = 20, CancellationToken cancellationToken = default)
        => Ok(await _service.GetImperfectSaleAsync(page, pageSize, cancellationToken));

    [AllowAnonymous]
    [HttpGet("search")]
    public async Task<IActionResult> Search(
        [FromQuery] string? q,
        [FromQuery] string? category,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        CancellationToken cancellationToken = default)
        => Ok(await _service.SearchProductsAsync(q ?? string.Empty, page, pageSize, category, cancellationToken));

    [AllowAnonymous]
    [HttpGet("suggest")]
    public async Task<ActionResult<SuggestResultDto>> Suggest(
        [FromQuery] string? q,
        [FromQuery] string mode = "products",
        [FromQuery] int limit = 8,
        [FromQuery] Guid? storeId = null,
        CancellationToken cancellationToken = default)
        => Ok(await _service.SuggestAsync(q ?? string.Empty, mode, limit, storeId, cancellationToken));

    [AllowAnonymous]
    [HttpGet("categories")]
    public async Task<IActionResult> Categories(CancellationToken cancellationToken = default)
        => Ok(await _service.GetCategoriesAsync(cancellationToken));

    [AllowAnonymous]
    [HttpGet("products/{productId:guid}")]
    public async Task<IActionResult> ProductDetails(Guid productId, CancellationToken cancellationToken)
    {
        var details = await _service.GetProductDetailsAsync(productId, cancellationToken);
        return details is null ? NotFound() : Ok(details);
    }

    [AllowAnonymous]
    [HttpGet("nearby-stores")]
    public async Task<IActionResult> NearbyStores([FromQuery] double latitude, [FromQuery] double longitude, [FromQuery] double radiusKm = 10, CancellationToken cancellationToken = default)
        => Ok(await _service.GetNearbyStoresAsync(latitude, longitude, radiusKm, cancellationToken));

    [AllowAnonymous]
    [HttpGet("stores")]
    public async Task<IActionResult> SearchStores([FromQuery] string? q, CancellationToken cancellationToken = default)
        => Ok(await _service.SearchStoresAsync(q ?? string.Empty, cancellationToken));

    [AllowAnonymous]
    [HttpGet("stores/{storeId:guid}")]
    public async Task<IActionResult> StoreDetails(Guid storeId, CancellationToken cancellationToken)
    {
        var store = await _service.GetStoreDetailsAsync(storeId, cancellationToken);
        return store is null ? NotFound() : Ok(store);
    }

    [AllowAnonymous]
    [HttpGet("stores/{storeId:guid}/banners")]
    public async Task<ActionResult<IReadOnlyList<StoreBannerDto>>> StoreBanners(
        Guid storeId,
        CancellationToken cancellationToken)
        => Ok(await _banners.ListActiveForCustomerStoreAsync(storeId, cancellationToken));

    [AllowAnonymous]
    [HttpGet("stores/{storeId:guid}/products")]
    public async Task<IActionResult> StoreProducts(
        Guid storeId,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        [FromQuery] string? q = null,
        [FromQuery] string? category = null,
        [FromQuery] List<Guid>? productIds = null,
        CancellationToken cancellationToken = default)
        => Ok(await _service.GetStoreProductsAsync(storeId, page, pageSize, productIds, q, category, cancellationToken));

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
    public async Task<ActionResult<CartDto>> GetCart([FromQuery] Guid? storeId, CancellationToken cancellationToken)
    {
        var cart = await _commerce.GetActiveCartAsync(storeId ?? Guid.Empty, cancellationToken);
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
    [HttpGet("shopping-list")]
    public async Task<ActionResult<ShoppingListDto>> GetShoppingList(CancellationToken cancellationToken)
        => Ok(await _shoppingList.GetAsync(cancellationToken));

    [Authorize(Roles = "Customer")]
    [HttpGet("shopping-list/suggest")]
    public async Task<ActionResult<IReadOnlyList<ShoppingListSuggestionDto>>> SuggestShoppingList(
        [FromQuery] string? q,
        CancellationToken cancellationToken)
        => Ok(await _shoppingList.SuggestAsync(q ?? string.Empty, cancellationToken));

    [Authorize(Roles = "Customer")]
    [HttpPost("shopping-list/items")]
    public async Task<ActionResult<ShoppingListDto>> AddShoppingListItem(
        [FromBody] AddShoppingListItemRequest request,
        CancellationToken cancellationToken)
        => Ok(await _shoppingList.AddAsync(request, cancellationToken));

    [Authorize(Roles = "Customer")]
    [HttpPatch("shopping-list/items/{itemId:guid}")]
    public async Task<ActionResult<ShoppingListDto>> UpdateShoppingListItem(
        [FromRoute] Guid itemId,
        [FromBody] UpdateShoppingListItemRequest request,
        CancellationToken cancellationToken)
        => Ok(await _shoppingList.UpdateAsync(itemId, request, cancellationToken));

    [Authorize(Roles = "Customer")]
    [HttpDelete("shopping-list/items/{itemId:guid}")]
    public async Task<ActionResult<ShoppingListDto>> RemoveShoppingListItem(
        [FromRoute] Guid itemId,
        CancellationToken cancellationToken)
        => Ok(await _shoppingList.RemoveAsync(itemId, cancellationToken));

    [Authorize(Roles = "Customer")]
    [HttpPost("shopping-list/clear-checked")]
    public async Task<ActionResult<ShoppingListDto>> ClearCheckedShoppingListItems(CancellationToken cancellationToken)
        => Ok(await _shoppingList.ClearCheckedAsync(cancellationToken));

    [Authorize(Roles = "Customer")]
    [HttpPost("shopping-list/uncheck-all")]
    public async Task<ActionResult<ShoppingListDto>> UncheckShoppingList(CancellationToken cancellationToken)
        => Ok(await _shoppingList.UncheckAllAsync(cancellationToken));

    [Authorize(Roles = "Customer")]
    [HttpPost("shopping-list/shop")]
    public async Task<ActionResult<ShopShoppingListResultDto>> ShopShoppingList(
        [FromBody] ShopShoppingListRequest request,
        CancellationToken cancellationToken)
        => Ok(await _shoppingList.ShopAsync(request, cancellationToken));

    [Authorize(Roles = "Customer")]
    [HttpPost("stock-watches")]
    public async Task<ActionResult<StockWatchListDto>> WatchStock(
        [FromBody] StockWatchRequest request,
        CancellationToken cancellationToken)
        => Ok(await _stockWatches.WatchAsync(request.ProductId, cancellationToken));

    [Authorize(Roles = "Customer")]
    [HttpDelete("stock-watches/{productId:guid}")]
    public async Task<ActionResult<StockWatchListDto>> UnwatchStock(
        Guid productId,
        CancellationToken cancellationToken)
        => Ok(await _stockWatches.UnwatchAsync(productId, cancellationToken));

    [Authorize(Roles = "Customer")]
    [HttpGet("stock-watches")]
    public async Task<ActionResult<StockWatchListDto>> MyStockWatches(CancellationToken cancellationToken)
        => Ok(await _stockWatches.ListMineAsync(cancellationToken));

    [Authorize(Roles = "Customer")]
    [HttpGet("imperfect-sale-watch")]
    public async Task<ActionResult<ImperfectSaleWatchStatusDto>> GetImperfectSaleWatch(CancellationToken cancellationToken)
        => Ok(await _imperfectSaleWatches.GetMineAsync(cancellationToken));

    [Authorize(Roles = "Customer")]
    [HttpPost("imperfect-sale-watch")]
    public async Task<ActionResult<ImperfectSaleWatchStatusDto>> WatchImperfectSale(CancellationToken cancellationToken)
        => Ok(await _imperfectSaleWatches.WatchAsync(cancellationToken));

    [Authorize(Roles = "Customer")]
    [HttpDelete("imperfect-sale-watch")]
    public async Task<ActionResult<ImperfectSaleWatchStatusDto>> UnwatchImperfectSale(CancellationToken cancellationToken)
        => Ok(await _imperfectSaleWatches.UnwatchAsync(cancellationToken));

    [Authorize(Roles = "Customer")]
    [HttpPost("enquiries")]
    public async Task<ActionResult<StoreEnquiryDto>> CreateEnquiry(
        [FromBody] CreateEnquiryRequest request,
        CancellationToken cancellationToken)
        => Ok(await _enquiries.CreateAsync(request, cancellationToken));

    [Authorize(Roles = "Customer")]
    [HttpGet("enquiries")]
    public async Task<ActionResult<IReadOnlyList<StoreEnquiryDto>>> MyEnquiries(CancellationToken cancellationToken)
        => Ok(await _enquiries.ListMineAsync(cancellationToken));

    [Authorize(Roles = "Customer")]
    [HttpGet("enquiries/{enquiryId:guid}")]
    public async Task<ActionResult<StoreEnquiryDto>> GetEnquiry(Guid enquiryId, CancellationToken cancellationToken)
        => Ok(await _enquiries.GetMineAsync(enquiryId, cancellationToken));

    [Authorize(Roles = "Customer")]
    [HttpPost("enquiries/{enquiryId:guid}/follow-up")]
    public async Task<ActionResult<StoreEnquiryDto>> FollowUpEnquiry(
        Guid enquiryId,
        [FromBody] CustomerFollowUpRequest request,
        CancellationToken cancellationToken)
        => Ok(await _enquiries.CustomerFollowUpAsync(enquiryId, request, cancellationToken));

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
        [FromQuery] double? lat = null,
        [FromQuery] double? lng = null,
        [FromQuery] string? line1 = null,
        [FromQuery] string? line2 = null,
        [FromQuery] string? city = null,
        [FromQuery] string? postalCode = null,
        [FromQuery] string? phone = null,
        [FromQuery] bool quoteDoorDash = true,
        [FromQuery] Guid? groupOrderId = null,
        CancellationToken cancellationToken = default)
        => Ok(await _orders.GetFulfillmentOptionsAsync(
            storeId,
            lat,
            lng,
            cancellationToken,
            new DoorDashDropoffHint(line1, line2, city, postalCode, phone, lat, lng),
            quoteDoorDash,
            groupOrderId));

    [Authorize(Roles = "Customer")]
    [HttpGet("addresses")]
    public async Task<ActionResult<IReadOnlyList<CustomerAddressDto>>> ListAddresses(CancellationToken cancellationToken)
        => Ok(await _addresses.ListAsync(cancellationToken));

    [Authorize(Roles = "Customer")]
    [HttpPost("addresses")]
    public async Task<ActionResult<CustomerAddressDto>> CreateAddress(
        [FromBody] UpsertCustomerAddressRequest request,
        CancellationToken cancellationToken)
        => Ok(await _addresses.CreateAsync(request, cancellationToken));

    [Authorize(Roles = "Customer")]
    [HttpPut("addresses/{addressId:guid}")]
    public async Task<ActionResult<CustomerAddressDto>> UpdateAddress(
        Guid addressId,
        [FromBody] UpsertCustomerAddressRequest request,
        CancellationToken cancellationToken)
        => Ok(await _addresses.UpdateAsync(addressId, request, cancellationToken));

    [Authorize(Roles = "Customer")]
    [HttpDelete("addresses/{addressId:guid}")]
    public async Task<IActionResult> DeleteAddress(Guid addressId, CancellationToken cancellationToken)
    {
        await _addresses.DeleteAsync(addressId, cancellationToken);
        return NoContent();
    }

    [AllowAnonymous]
    [HttpGet("groups/invite/{token}")]
    public async Task<ActionResult<GroupInvitePreviewDto>> PreviewGroupInvite(string token, CancellationToken cancellationToken)
        => Ok(await _groups.PreviewInviteAsync(token, cancellationToken));

    [Authorize(Roles = "Customer")]
    [HttpGet("groups")]
    public async Task<ActionResult<IReadOnlyList<GroupSummaryDto>>> MyGroups(CancellationToken cancellationToken)
        => Ok(await _groups.ListMineAsync(cancellationToken));

    [Authorize(Roles = "Customer")]
    [HttpPost("groups")]
    public async Task<ActionResult<GroupDetailDto>> CreateGroup([FromBody] CreateGroupRequest request, CancellationToken cancellationToken)
        => Ok(await _groups.CreateAsync(request.Name, cancellationToken));

    [Authorize(Roles = "Customer")]
    [HttpPost("groups/join/{token}")]
    public async Task<ActionResult<GroupDetailDto>> JoinGroup(string token, CancellationToken cancellationToken)
        => Ok(await _groups.JoinAsync(token, cancellationToken));

    [Authorize(Roles = "Customer")]
    [HttpGet("groups/{groupId:guid}")]
    public async Task<ActionResult<GroupDetailDto>> GetGroup(Guid groupId, CancellationToken cancellationToken)
        => Ok(await _groups.GetAsync(groupId, cancellationToken));

    [Authorize(Roles = "Customer")]
    [HttpPut("groups/{groupId:guid}")]
    public async Task<ActionResult<GroupDetailDto>> RenameGroup(Guid groupId, [FromBody] RenameGroupRequest request, CancellationToken cancellationToken)
        => Ok(await _groups.RenameAsync(groupId, request.Name, cancellationToken));

    [Authorize(Roles = "Customer")]
    [HttpPost("groups/{groupId:guid}/invite/rotate")]
    public async Task<ActionResult<GroupDetailDto>> RotateGroupInvite(Guid groupId, CancellationToken cancellationToken)
        => Ok(await _groups.RotateInviteAsync(groupId, cancellationToken));

    [Authorize(Roles = "Customer")]
    [HttpPut("groups/{groupId:guid}/invite")]
    public async Task<ActionResult<GroupDetailDto>> SetGroupInvite(Guid groupId, [FromBody] GroupInviteEnabledRequest request, CancellationToken cancellationToken)
        => Ok(await _groups.SetInviteEnabledAsync(groupId, request.Enabled, cancellationToken));

    [Authorize(Roles = "Customer")]
    [HttpPost("groups/{groupId:guid}/close")]
    public async Task<ActionResult<GroupDetailDto>> CloseGroup(Guid groupId, CancellationToken cancellationToken)
        => Ok(await _groups.CloseAsync(groupId, cancellationToken));

    [Authorize(Roles = "Customer")]
    [HttpPost("groups/{groupId:guid}/leave")]
    public async Task<IActionResult> LeaveGroup(Guid groupId, CancellationToken cancellationToken)
    {
        await _groups.LeaveAsync(groupId, cancellationToken);
        return NoContent();
    }

    [Authorize(Roles = "Customer")]
    [HttpDelete("groups/{groupId:guid}/members/{memberUserId:guid}")]
    public async Task<ActionResult<GroupDetailDto>> RemoveGroupMember(Guid groupId, Guid memberUserId, CancellationToken cancellationToken)
        => Ok(await _groups.RemoveMemberAsync(groupId, memberUserId, cancellationToken));

    [Authorize(Roles = "Customer")]
    [HttpPost("groups/{groupId:guid}/items")]
    public async Task<ActionResult<GroupDetailDto>> AddGroupItem(Guid groupId, [FromBody] AddGroupItemRequest request, CancellationToken cancellationToken)
        => Ok(await _groups.AddItemAsync(groupId, request.ProductId, request.Quantity, cancellationToken));

    [Authorize(Roles = "Customer")]
    [HttpPut("groups/{groupId:guid}/items/{itemId:guid}")]
    public async Task<ActionResult<GroupDetailDto>> UpdateGroupItem(Guid groupId, Guid itemId, [FromBody] UpdateGroupItemRequest request, CancellationToken cancellationToken)
        => Ok(await _groups.SetItemQuantityAsync(groupId, itemId, request.Quantity, cancellationToken));

    [Authorize(Roles = "Customer")]
    [HttpPut("groups/{groupId:guid}/orders/{groupOrderId:guid}/payer")]
    public async Task<ActionResult<GroupDetailDto>> SetGroupPayer(
        Guid groupId,
        Guid groupOrderId,
        [FromBody] SetGroupPayerRequest request,
        CancellationToken cancellationToken)
        => Ok(await _groups.SetBackupPayerAsync(groupId, groupOrderId, request.MemberUserId, cancellationToken));

    [Authorize(Roles = "Customer")]
    [HttpGet("groups/orders/{groupOrderId:guid}/checkout")]
    public async Task<ActionResult<GroupCheckoutCartDto>> GroupCheckoutCart(Guid groupOrderId, CancellationToken cancellationToken)
        => Ok(await _groups.GetCheckoutCartAsync(groupOrderId, cancellationToken));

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
    [HttpGet("orders/spent")]
    public async Task<ActionResult<CustomerSpendingDto>> MySpending(
        [FromQuery] string? period,
        [FromQuery] string? from,
        [FromQuery] string? to,
        CancellationToken cancellationToken)
    {
        if (!TryResolveSpendingWindow(period, from, to, out var start, out var end, out var error))
            return BadRequest(new { message = error });
        return Ok(await _orders.GetMySpendingAsync(start, end, cancellationToken));
    }

    [Authorize(Roles = "Customer")]
    [HttpGet("orders/{orderId:guid}")]
    public async Task<ActionResult<CustomerOrderDto>> GetOrder(Guid orderId, CancellationToken cancellationToken)
        => Ok(await _orders.GetMyOrderAsync(orderId, cancellationToken));

    [Authorize(Roles = "Customer")]
    [HttpPost("orders/{orderId:guid}/cancel")]
    public async Task<ActionResult<CustomerOrderDto>> CancelOrder(Guid orderId, CancellationToken cancellationToken)
        => Ok(await _orders.CancelMyOrderAsync(orderId, cancellationToken));

    [Authorize(Roles = "Customer")]
    [HttpPost("orders/{orderId:guid}/return")]
    [RequestSizeLimit(10 * 1024 * 1024)]
    public async Task<ActionResult<CustomerOrderDto>> RequestReturn(
        Guid orderId,
        [FromForm] string reason,
        [FromForm] bool refundToWallet = true,
        IFormFile? photo = null,
        CancellationToken cancellationToken = default)
    {
        try
        {
            if (photo is null || photo.Length == 0)
                return BadRequest(new { message = "A photo of the returned items is required." });

            if (photo.Length > 8 * 1024 * 1024)
                return BadRequest(new { message = "Photo must be 8 MB or smaller." });

            var contentType = string.IsNullOrWhiteSpace(photo.ContentType) ? "" : photo.ContentType;
            var extension = Path.GetExtension(photo.FileName ?? "").ToLowerInvariant();
            var looksLikeImage =
                AllowedReturnImageTypes.Contains(contentType) ||
                extension is ".jpg" or ".jpeg" or ".png" or ".webp" or ".gif";
            if (!looksLikeImage)
                return BadRequest(new { message = "Upload a JPG, PNG, WEBP, or GIF photo." });

            await using var stream = photo.OpenReadStream();
            var fileName = string.IsNullOrWhiteSpace(photo.FileName) ? "return.jpg" : photo.FileName;
            var imageUrl = await _imageStorage.UploadProductImageAsync(stream, fileName, cancellationToken);

            return Ok(await _orders.RequestReturnAsync(
                orderId,
                new RequestOrderReturnRequest(reason, imageUrl, refundToWallet),
                cancellationToken));
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [Authorize(Roles = "Customer")]
    [HttpGet("wallet")]
    public async Task<ActionResult<CustomerWalletDto>> GetWallet(
        [FromQuery] Guid? storeId,
        CancellationToken cancellationToken)
        => Ok(await _wallet.GetMineAsync(storeId, cancellationToken));

    [Authorize(Roles = "Customer")]
    [HttpPost("push-token")]
    public async Task<IActionResult> RegisterPushToken(
        [FromBody] RegisterPushTokenRequest request,
        CancellationToken cancellationToken)
    {
        await _customerPush.RegisterTokenAsync(request.ExpoPushToken, request.Platform, cancellationToken);
        return NoContent();
    }

    [Authorize(Roles = "Customer")]
    [HttpPut("deal-reminders")]
    public async Task<IActionResult> SetDealReminders(
        [FromBody] DealReminderPreferenceRequest request,
        CancellationToken cancellationToken)
    {
        await _dealReminders.SetEnabledAsync(request.Enabled, cancellationToken);
        return NoContent();
    }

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

    /// <summary>Native Payment Sheet: returns a PaymentIntent client secret.</summary>
    [Authorize(Roles = "Customer")]
    [HttpPost("orders/{orderId:guid}/payment-sheet")]
    public async Task<ActionResult<OrderPaymentSheetDto>> CreateOrderPaymentSheet(
        Guid orderId,
        CancellationToken cancellationToken)
    {
        if (_currentUser.Role != UserRole.Customer)
            return Forbid();

        var sheet = await _payments.CreateOrderPaymentSheetAsync(
            orderId,
            _currentUser.UserId,
            cancellationToken);

        return Ok(sheet);
    }

    /// <summary>Records a successful in-app Stripe payment and notifies the store.</summary>
    [Authorize(Roles = "Customer")]
    [HttpPost("orders/{orderId:guid}/confirm-payment")]
    public async Task<ActionResult<CustomerOrderDto>> ConfirmOrderPayment(
        Guid orderId,
        CancellationToken cancellationToken)
    {
        if (_currentUser.Role != UserRole.Customer)
            return Forbid();

        var order = await _payments.ConfirmOrderPaymentAsync(
            orderId,
            _currentUser.UserId,
            cancellationToken);

        return Ok(order);
    }

    private static bool TryResolveSpendingWindow(
        string? period,
        string? from,
        string? to,
        out DateTime? startUtc,
        out DateTime? endUtcExclusive,
        out string? error)
    {
        startUtc = null;
        endUtcExclusive = null;
        error = null;
        var key = (period ?? "30d").Trim().ToLowerInvariant();
        if (key is "custom")
        {
            if (!TryParseLocalDate(from, out var fromDate) || !TryParseLocalDate(to, out var toDate))
            {
                error = "Choose a start date and an end date.";
                return false;
            }

            if (fromDate > toDate)
            {
                error = "From date must be on or before To date.";
                return false;
            }

            var todayLocal = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, AustraliaEasternTime.Zone).Date;
            if (fromDate.Date > todayLocal || toDate.Date > todayLocal)
            {
                error = "Dates cannot be in the future.";
                return false;
            }

            startUtc = LocalDateStartUtc(fromDate);
            endUtcExclusive = LocalDateStartUtc(toDate.AddDays(1));
            return true;
        }

        if (key is "all") return true;

        var zone = AustraliaEasternTime.Zone;
        var local = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, zone);
        var localStart = key switch
        {
            "7d" => local.AddDays(-7),
            "month" => new DateTime(local.Year, local.Month, 1),
            "year" => new DateTime(local.Year, 1, 1),
            _ => local.AddDays(-30)
        };
        startUtc = TimeZoneInfo.ConvertTimeToUtc(DateTime.SpecifyKind(localStart, DateTimeKind.Unspecified), zone);
        return true;
    }

    private static bool TryParseLocalDate(string? value, out DateTime localDate)
        => DateTime.TryParseExact(
            (value ?? "").Trim(),
            "yyyy-MM-dd",
            CultureInfo.InvariantCulture,
            DateTimeStyles.None,
            out localDate);

    private static DateTime LocalDateStartUtc(DateTime localDate)
        => TimeZoneInfo.ConvertTimeToUtc(
            DateTime.SpecifyKind(localDate.Date, DateTimeKind.Unspecified),
            AustraliaEasternTime.Zone);
}
