using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Supermarket.Application.Auth.Interfaces;
using Supermarket.Application.Comms.Interfaces;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Application.Customer;
using Supermarket.Application.Delivery.Interfaces;
using Supermarket.Application.Notifications.Interfaces;
using Supermarket.Application.Orders;
using Supermarket.Application.Orders.Interfaces;
using Supermarket.Application.Orders.Models;
using Supermarket.Application.Payments.Interfaces;
using Supermarket.Application.Wallet.Interfaces;
using Supermarket.Domain.Entities;
using Supermarket.Domain.Enums;
using Supermarket.Infrastructure.Customer;
using Supermarket.Infrastructure.Notifications;
using Supermarket.Infrastructure.Stores;

namespace Supermarket.Infrastructure.Orders;

public sealed class OrderService : IOrderService
{
    private const string StoreNotifiedAfterPaymentNote = "Store notified after online payment";

    private readonly IApplicationDbContext _db;
    private readonly ICurrentUser _currentUser;
    private readonly IStoreScopeService _storeScope;
    private readonly IEmailSender _emailSender;
    private readonly ICustomerPushService _customerPush;
    private readonly ICustomerWalletService _wallet;
    private readonly IStripePaymentLookup _stripePayments;
    private readonly IDoorDashDriveService _doorDash;
    private readonly ILogger<OrderService> _logger;

    public OrderService(
        IApplicationDbContext db,
        ICurrentUser currentUser,
        IStoreScopeService storeScope,
        IEmailSender emailSender,
        ICustomerPushService customerPush,
        ICustomerWalletService wallet,
        IStripePaymentLookup stripePayments,
        IDoorDashDriveService doorDash,
        ILogger<OrderService> logger)
    {
        _db = db;
        _currentUser = currentUser;
        _storeScope = storeScope;
        _emailSender = emailSender;
        _customerPush = customerPush;
        _wallet = wallet;
        _stripePayments = stripePayments;
        _doorDash = doorDash;
        _logger = logger;
    }

    public async Task<FulfillmentOptionsDto> GetFulfillmentOptionsAsync(
        Guid storeId,
        double? deliveryLatitude = null,
        double? deliveryLongitude = null,
        CancellationToken cancellationToken = default,
        DoorDashDropoffHint? dropoff = null,
        bool quoteDoorDash = true,
        Guid? groupOrderId = null)
    {
        EnsureCustomer();

        var store = await _db.Stores.AsNoTracking()
            .FirstOrDefaultAsync(s => s.Id == storeId && s.IsActive, cancellationToken)
            ?? throw new InvalidOperationException("Store not found.");

        var cart = groupOrderId is Guid groupCartId
            ? await LoadGroupCheckoutCartAsync(groupCartId, storeId, cancellationToken)
            : await LoadActiveCartAsync(storeId, cancellationToken);
        var expiryCheck = await EvaluateDeliveryExpiryAsync(store, cart, cancellationToken);

        string? distanceBlock = null;
        if (deliveryLatitude is double lat && deliveryLongitude is double lng &&
            store.Latitude is double storeLat && store.Longitude is double storeLng)
        {
            var distanceKm = HaversineKm(storeLat, storeLng, lat, lng);
            if (distanceKm > store.DeliveryRadiusKm)
                distanceBlock = $"Delivery address is outside the {store.DeliveryRadiusKm:0.#} km delivery radius.";
        }

        var options = new List<FulfillmentOptionDto>();
        decimal? cachedOrderValue = null;

        async Task<decimal> CartOrderValueAsync()
        {
            cachedOrderValue ??= cart.Items.Count > 0
                ? await GetCartOrderValueAsync(cart, cancellationToken)
                : 0m;
            return cachedOrderValue.Value;
        }

        if (store.PickupEnabled)
        {
            options.Add(new FulfillmentOptionDto(
                FulfillmentType.StorePickup,
                cart.Items.Count > 0,
                cart.Items.Count == 0 ? "Add products to your list first." : null,
                null,
                null,
                [PaymentMethod.OnlineCard]));
        }

        if (store.StoreDeliveryEnabled)
        {
            var blockReason = expiryCheck.BlockReason ?? distanceBlock;
            if (cart.Items.Count == 0)
                blockReason = "Add products to your list first.";

            var payments = new List<PaymentMethod> { PaymentMethod.OnlineCard };
            if (store.AllowCashOnDelivery)
                payments.Add(PaymentMethod.CashOnDelivery);

            var discountedTotal = await CartOrderValueAsync();

            if (blockReason is null
                && cart.Items.Count > 0
                && discountedTotal < store.StoreDeliveryMinOrder)
            {
                blockReason = $"Minimum order for store delivery is {store.StoreDeliveryMinOrder:C}.";
            }

            var deliveryFee = DeliveryFeeTiers.ResolveFromStoreJson(
                discountedTotal,
                store.StoreDeliveryMinOrder,
                store.DeliveryFeeTiersJson,
                store.StoreDeliveryFee);

            options.Add(new FulfillmentOptionDto(
                FulfillmentType.StoreDelivery,
                blockReason is null && cart.Items.Count > 0,
                blockReason,
                deliveryFee,
                store.StoreDeliveryEtaHours,
                payments,
                DeliveryPromise.Label(DateTime.UtcNow, store.TimeZoneId, store.DeliveryByLocalTime)));
        }

        if (_doorDash.IsConfigured && store.ThirdPartyDeliveryEnabled)
        {
            var blockReason = expiryCheck.BlockReason ?? distanceBlock;
            if (cart.Items.Count == 0)
                blockReason = "Add products to your list first.";
            if (blockReason is null &&
                (dropoff is null ||
                 string.IsNullOrWhiteSpace(dropoff.Line1) ||
                 string.IsNullOrWhiteSpace(dropoff.City) ||
                 string.IsNullOrWhiteSpace(dropoff.PostalCode)))
            {
                blockReason = "Enter a delivery address to see DoorDash pricing.";
            }

            decimal? courierFee = null;
            if (blockReason is null && dropoff is not null && !quoteDoorDash)
            {
                blockReason = "Getting DoorDash price…";
            }
            else if (blockReason is null && dropoff is not null)
            {
                try
                {
                    var orderValue = await CartOrderValueAsync();
                    using var quoteCts = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
                    quoteCts.CancelAfter(TimeSpan.FromSeconds(12));
                    var quote = await _doorDash.QuoteAsync(
                        store,
                        $"quote-{Guid.NewGuid():N}",
                        dropoff,
                        orderValue,
                        null,
                        null,
                        false,
                        quoteCts.Token);
                    courierFee = quote.FeeAud;
                }
                catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
                {
                    blockReason = "DoorDash pricing is taking too long. Try again.";
                }
                catch (InvalidOperationException ex)
                {
                    blockReason = ex.Message;
                }
            }

            options.Add(new FulfillmentOptionDto(
                FulfillmentType.ThirdPartyDelivery,
                blockReason is null && cart.Items.Count > 0 && courierFee is not null,
                blockReason,
                courierFee,
                store.ThirdPartyDeliveryEtaHours,
                [PaymentMethod.OnlineCard],
                "DoorDash"));
        }

        var (_, _, todayHours) = StoreHoursEvaluator.Evaluate(store.OpeningHoursJson, store.TimeZoneId);
        var weeklyHours = StoreHoursEvaluator.GetWeeklyHours(store.OpeningHoursJson)
            .Select(d => new PickupHoursDayDto(d.Day, d.HoursLabel, d.IsClosed, d.OpenTime, d.CloseTime))
            .ToList();

        return new FulfillmentOptionsDto(
            store.Id,
            store.Name,
            string.IsNullOrWhiteSpace(store.StoreDeliveryDescription) ? null : store.StoreDeliveryDescription.Trim(),
            options,
            weeklyHours,
            todayHours);
    }

    public async Task<CustomerOrderDto> PlaceOrderAsync(
        PlaceOrderRequest request,
        CancellationToken cancellationToken = default)
    {
        EnsureCustomer();

        var store = await _db.Stores
            .FirstOrDefaultAsync(s => s.Id == request.StoreId && s.IsActive, cancellationToken)
            ?? throw new InvalidOperationException("Store not found.");

        ValidateFulfillmentEnabled(store, request.FulfillmentType);
        ValidatePaymentRules(request.FulfillmentType, request.PaymentMethod, store);

        if (request.FulfillmentType == FulfillmentType.StorePickup)
        {
            if (request.PlannedPickupAtUtc is null)
                throw new InvalidOperationException("Pickup time is required.");
            if (request.PlannedPickupAtUtc <= DateTime.UtcNow.AddMinutes(-5))
                throw new InvalidOperationException(
                    "That pickup time has already passed. Choose a later date or time when you will collect.");

            var pickupUtc = new DateTimeOffset(
                DateTime.SpecifyKind(request.PlannedPickupAtUtc.Value.ToUniversalTime(), DateTimeKind.Utc));
            if (!StoreHoursEvaluator.TryValidatePickupWithinHours(
                    store.OpeningHoursJson,
                    store.TimeZoneId,
                    pickupUtc,
                    out var hoursError))
            {
                throw new InvalidOperationException(hoursError ?? "Choose a pickup time during store opening hours.");
            }
        }
        else
        {
            if (request.DeliveryAddress is null || string.IsNullOrWhiteSpace(request.DeliveryAddress.Line1))
                throw new InvalidOperationException("Delivery address is required.");
            if (string.IsNullOrWhiteSpace(request.DeliveryAddress.City))
                throw new InvalidOperationException("City is required.");
            if (string.IsNullOrWhiteSpace(request.DeliveryAddress.PostalCode))
                throw new InvalidOperationException("Postcode is required.");

            var phone = request.DeliveryAddress.Phone?.Trim();
            if (string.IsNullOrWhiteSpace(phone))
                throw new InvalidOperationException("A contact phone number is required for delivery.");
            if (!CustomerAddressService.IsValidPhone(phone))
                throw new InvalidOperationException("Enter a valid phone number (e.g. 04XX XXX XXX or +61…).");

            if (request.DeliveryPreference is null)
                throw new InvalidOperationException("Choose how you want the order delivered.");
            if (request.DeliveryPreference == DeliveryPreference.Custom &&
                string.IsNullOrWhiteSpace(request.DeliveryPreferenceNote))
                throw new InvalidOperationException("Enter your custom delivery instructions.");
        }

        var customerId = _currentUser.UserId;
        var customer = await _db.Users.AsNoTracking()
            .FirstOrDefaultAsync(u => u.Id == customerId && u.IsActive, cancellationToken)
            ?? throw new InvalidOperationException("Customer not found.");

        GroupOrder? groupOrder = null;
        if (request.GroupOrderId is Guid requestedGroupOrderId)
            groupOrder = await ClaimGroupCheckoutAsync(requestedGroupOrderId, request.StoreId, cancellationToken);

        var checkoutSaved = false;
        try
        {
        var cart = groupOrder is null
            ? await LoadActiveCartAsync(request.StoreId, cancellationToken)
            : CartFromGroupOrder(groupOrder);
        if (cart.Items.Count == 0)
            throw new InvalidOperationException("Add products to your list before checkout.");

        var etaHours = request.FulfillmentType switch
        {
            FulfillmentType.StoreDelivery => store.StoreDeliveryEtaHours,
            FulfillmentType.ThirdPartyDelivery => store.ThirdPartyDeliveryEtaHours,
            _ => 0
        };

        if (request.FulfillmentType is FulfillmentType.StoreDelivery or FulfillmentType.ThirdPartyDelivery)
        {
            var expiryCheck = await EvaluateDeliveryExpiryAsync(store, cart, cancellationToken, etaHours);
            if (expiryCheck.BlockReason is not null)
                throw new InvalidOperationException(expiryCheck.BlockReason);

            if (request.DeliveryAddress?.Latitude is not double ||
                request.DeliveryAddress.Longitude is not double)
            {
                throw new InvalidOperationException("Delivery location is required so we can confirm you are in range.");
            }
        }

        var lineItems = await BuildOrderLinesAsync(cart, cancellationToken);
        var subtotal = lineItems.Sum(l => l.UnitPrice * l.Quantity);
        var discountedTotal = lineItems.Sum(l => l.DiscountedUnitPrice * l.Quantity);
        var discountAmount = subtotal - discountedTotal;

        if (request.FulfillmentType is FulfillmentType.StoreDelivery or FulfillmentType.ThirdPartyDelivery)
        {
            var lat = request.DeliveryAddress!.Latitude!.Value;
            var lng = request.DeliveryAddress.Longitude!.Value;

            if (store.Latitude is double storeLat && store.Longitude is double storeLng)
            {
                var deliveryDistanceKm = HaversineKm(storeLat, storeLng, lat, lng);
                if (deliveryDistanceKm > store.DeliveryRadiusKm)
                    throw new InvalidOperationException($"Delivery address is outside the {store.DeliveryRadiusKm:0.#} km delivery radius.");
            }
        }

        if (request.FulfillmentType == FulfillmentType.StoreDelivery &&
            discountedTotal < store.StoreDeliveryMinOrder)
        {
            throw new InvalidOperationException(
                $"Minimum order for store delivery is {store.StoreDeliveryMinOrder:C}.");
        }

        DoorDashQuoteResult? doorDashQuote = null;
        if (request.FulfillmentType == FulfillmentType.ThirdPartyDelivery)
        {
            if (!_doorDash.IsConfigured || !store.ThirdPartyDeliveryEnabled)
                throw new InvalidOperationException("DoorDash delivery is not available at this store.");

            var dropoff = new DoorDashDropoffHint(
                request.DeliveryAddress!.Line1,
                request.DeliveryAddress.Line2,
                request.DeliveryAddress.City,
                request.DeliveryAddress.PostalCode,
                request.DeliveryAddress.Phone ?? customer.PhoneNumber,
                request.DeliveryAddress.Latitude,
                request.DeliveryAddress.Longitude);
            doorDashQuote = await _doorDash.QuoteAsync(
                store,
                $"quote-{Guid.NewGuid():N}",
                dropoff,
                discountedTotal,
                customer.FullName,
                request.DeliveryPreferenceNote,
                request.DeliveryPreference == DeliveryPreference.LeaveAtDoor,
                cancellationToken);
        }

        var deliveryFee = request.FulfillmentType switch
        {
            FulfillmentType.StoreDelivery
                => DeliveryFeeTiers.ResolveFromStoreJson(
                    discountedTotal,
                    store.StoreDeliveryMinOrder,
                    store.DeliveryFeeTiersJson,
                    store.StoreDeliveryFee),
            FulfillmentType.ThirdPartyDelivery => doorDashQuote!.FeeAud,
            _ => 0m
        };

        var itemMarkup = lineItems.Sum(l => CustomerItemMarkup.ForPricedQuantity(l.DiscountedUnitPrice, l.Quantity));
        var customerMerchandise = discountedTotal + itemMarkup;
        var merchandiseAndDelivery = customerMerchandise + deliveryFee;
        var platformFee = PlatformFee.Calculate(merchandiseAndDelivery);
        var total = merchandiseAndDelivery + platformFee;
        var now = DateTime.UtcNow;

        // Cash on delivery: the service fee and item markup are charged by card up front.
        // Goods at the store price, plus delivery, are paid in cash.
        var serviceFeeOnline = request.PaymentMethod == PaymentMethod.CashOnDelivery
            && request.PayServiceFeeOnline
            && (platformFee > 0m || itemMarkup > 0m);

        var order = new Order
        {
            CustomerId = customerId,
            GroupOrderId = groupOrder?.Id,
            StoreId = store.Id,
            Status = OrderStatus.Placed,
            FulfillmentType = request.FulfillmentType,
            PaymentMethod = request.PaymentMethod,
            SubtotalAmount = subtotal,
            DiscountAmount = discountAmount,
            DeliveryFee = deliveryFee,
            PlatformFeeAmount = platformFee,
            ItemMarkupAmount = itemMarkup,
            TotalAmount = total,
            WalletAmountApplied = 0m,
            AmountDue = serviceFeeOnline ? total - platformFee - itemMarkup : total,
            ServiceFeeOnline = serviceFeeOnline,
            PlacedAtUtc = now,
            PlannedPickupAtUtc = request.FulfillmentType == FulfillmentType.StorePickup
                ? request.PlannedPickupAtUtc!.Value.ToUniversalTime()
                : null,
            DeliveryEtaUtc = request.FulfillmentType is FulfillmentType.StoreDelivery or FulfillmentType.ThirdPartyDelivery
                ? DeliveryPromise.ResolveUtc(now, store.TimeZoneId, store.DeliveryByLocalTime, etaHours)
                : null,
            CustomerNotes = string.IsNullOrWhiteSpace(request.CustomerNotes) ? null : request.CustomerNotes.Trim(),
            AllowBrandSubstitution = request.AllowBrandSubstitution,
            DeliveryPreference = request.FulfillmentType is FulfillmentType.StoreDelivery or FulfillmentType.ThirdPartyDelivery
                ? request.DeliveryPreference
                : null,
            DeliveryPreferenceNote = request.FulfillmentType is FulfillmentType.StoreDelivery or FulfillmentType.ThirdPartyDelivery
                ? string.IsNullOrWhiteSpace(request.DeliveryPreferenceNote)
                    ? null
                    : request.DeliveryPreferenceNote.Trim()
                : null,
            ThirdPartyProvider = request.FulfillmentType == FulfillmentType.ThirdPartyDelivery ? "doordash" : null,
            ThirdPartyQuoteId = doorDashQuote?.ExternalDeliveryId,
            ThirdPartyTrackingUrl = doorDashQuote?.TrackingUrl,
            ThirdPartySupportReference = doorDashQuote?.SupportReference,
            ThirdPartyTrackingId = doorDashQuote?.SupportReference
        };

        if (request.DeliveryAddress is not null)
        {
            order.DeliveryAddressLine1 = request.DeliveryAddress.Line1.Trim();
            order.DeliveryAddressLine2 = string.IsNullOrWhiteSpace(request.DeliveryAddress.Line2)
                ? null
                : request.DeliveryAddress.Line2.Trim();
            order.DeliveryCity = request.DeliveryAddress.City.Trim();
            order.DeliveryPostalCode = request.DeliveryAddress.PostalCode.Trim();
            order.DeliveryPhone = string.IsNullOrWhiteSpace(request.DeliveryAddress.Phone)
                ? customer.PhoneNumber
                : request.DeliveryAddress.Phone.Trim();
            order.DeliveryLatitude = request.DeliveryAddress.Latitude;
            order.DeliveryLongitude = request.DeliveryAddress.Longitude;
        }

        foreach (var line in lineItems)
        {
            order.Items.Add(new OrderItem
            {
                ProductId = line.ProductId,
                InventoryItemId = line.InventoryItemId,
                Quantity = line.Quantity,
                UnitPrice = line.UnitPrice,
                DiscountPercent = line.DiscountPercent,
                DiscountedUnitPrice = line.DiscountedUnitPrice,
                IsDamaged = line.IsDamaged,
                ExpiryDate = line.ExpiryDate,
                DamageNotes = line.DamageNotes
            });
        }

        AppendStatusHistory(order, OrderStatus.Placed, "Order placed");

        // Track the order before debiting so wallet ledger OrderId FK resolves on SaveChanges.
        _db.Orders.Add(order);

        // COD charges the service fee and item markup by card, so wallet credit only covers store goods and delivery.
        var walletEligible = serviceFeeOnline ? total - platformFee - itemMarkup : total;
        if (request.UseWalletCredit && walletEligible > 0)
        {
            var applied = await _wallet.DebitAsync(
                customerId,
                store.Id,
                walletEligible,
                $"Applied to order at {store.Name}",
                order.Id,
                cancellationToken);
            order.WalletAmountApplied = applied;
            order.AmountDue = Math.Round(walletEligible - applied, 2, MidpointRounding.AwayFromZero);
        }

        var paymentStatus = request.PaymentMethod switch
        {
            PaymentMethod.PayInStore => PaymentStatus.NotRequired,
            PaymentMethod.CashOnDelivery => serviceFeeOnline ? PaymentStatus.Pending : PaymentStatus.NotRequired,
            PaymentMethod.OnlineCard => order.AmountDue < 0.50m ? PaymentStatus.Paid : PaymentStatus.Pending,
            _ => PaymentStatus.NotRequired
        };
        order.PaymentStatus = paymentStatus;

        if (order.PaymentStatus == PaymentStatus.Pending)
            await CancelOtherUnpaidOnlineOrdersAsync(customerId, store.Id, order.Id, cancellationToken);

        // Keep the cart until online payment succeeds. Cancelling payment leaves the items here.
        (string Email, string Subject, string Body)? ownerMail = null;
        if (order.PaymentStatus != PaymentStatus.Pending)
        {
            if (groupOrder is null)
            {
                cart.IsActive = false;
                _db.CartItems.RemoveRange(cart.Items);
            }
            else
            {
                MarkGroupOrderPlaced(groupOrder, order.Id);
            }
            ownerMail = await NotifyOwnerAsync(order, store, customer, lineItems, cancellationToken);
        }
        else if (groupOrder is not null)
        {
            groupOrder.CheckoutOrderId = order.Id;
            groupOrder.UpdatedAtUtc = DateTime.UtcNow;
        }

        await _db.SaveChangesAsync(cancellationToken);
        checkoutSaved = true;

        if (ownerMail is { } placedMail)
            await SendOwnerOrderEmailAsync(store.Id, order.Id, placedMail.Email, placedMail.Subject, placedMail.Body, cancellationToken);

        order.Store = store;
        if (order.PaymentStatus != PaymentStatus.Pending)
            await NotifyCustomerStatusAsync(order, null, cancellationToken);
        return ToCustomerDto(order, store.Name);
        }
        catch
        {
            if (!checkoutSaved && groupOrder is not null && groupOrder.Status == GroupOrderStatus.CheckingOut)
            {
                groupOrder.Status = GroupOrderStatus.Open;
                groupOrder.CheckoutUserId = null;
                groupOrder.ConcurrencyStamp = Guid.NewGuid();
                await _db.SaveChangesAsync(cancellationToken);
            }
            throw;
        }
    }

    public async Task NotifyStoreOfPaidOrderAsync(
        Guid orderId,
        CancellationToken cancellationToken = default)
    {
        var order = await _db.Orders
            .Include(o => o.Items).ThenInclude(i => i.Product)
            .Include(o => o.Customer)
            .Include(o => o.Store)
            .FirstOrDefaultAsync(o => o.Id == orderId, cancellationToken);

        if (order is null || order.Store is null || order.Customer is null)
            return;

        if (!order.OnlinePaymentSettled)
            return;

        var alreadyNotified = await _db.OrderStatusHistories.AsNoTracking()
            .AnyAsync(
                h => h.OrderId == order.Id && h.Notes == StoreNotifiedAfterPaymentNote,
                cancellationToken);
        if (alreadyNotified)
            return;

        var lines = order.Items
            .Select(i => new OrderLineBuild(
                i.ProductId,
                i.InventoryItemId,
                i.Quantity,
                i.UnitPrice,
                i.DiscountPercent,
                i.DiscountedUnitPrice,
                i.IsDamaged,
                i.ExpiryDate,
                i.DamageNotes,
                i.Product?.Name ?? "Product"))
            .ToList();

        var ownerMail = await NotifyOwnerAsync(order, order.Store, order.Customer, lines, cancellationToken);
        AppendStatusHistory(order, order.Status, StoreNotifiedAfterPaymentNote);
        if (order.GroupOrderId is Guid paidGroupOrderId)
            await MarkGroupOrderPlacedAsync(paidGroupOrderId, order.Id, cancellationToken);
        else
            await CloseActiveCartAsync(order.CustomerId, order.StoreId, cancellationToken);
        await CancelOtherUnpaidOnlineOrdersAsync(order.CustomerId, order.StoreId, order.Id, cancellationToken);
        await _db.SaveChangesAsync(cancellationToken);

        if (ownerMail is { } paidMail)
            await SendOwnerOrderEmailAsync(order.StoreId, order.Id, paidMail.Email, paidMail.Subject, paidMail.Body, cancellationToken);
    }

    public async Task ReturnUnpaidOnlineOrdersToCartAsync(
        Guid? storeId,
        CancellationToken cancellationToken = default)
    {
        EnsureCustomer();

        var query = _db.Orders
            .Include(o => o.Items)
            .Where(o => o.CustomerId == _currentUser.UserId
                && (o.PaymentMethod == PaymentMethod.OnlineCard || o.ServiceFeeOnline)
                && (o.PaymentStatus == PaymentStatus.Pending || o.PaymentStatus == PaymentStatus.Failed)
                && o.Status != OrderStatus.Cancelled
                && o.Status != OrderStatus.Delivered);

        if (storeId is { } sid && sid != Guid.Empty)
            query = query.Where(o => o.StoreId == sid);

        var unpaid = await query
            .OrderByDescending(o => o.PlacedAtUtc)
            .ToListAsync(cancellationToken);

        var settled = new List<Order>();
        var stillUnpaid = new List<Order>();
        foreach (var order in unpaid)
        {
            if (!string.IsNullOrWhiteSpace(order.StripePaymentIntentId))
            {
                var stripeStatus = await _stripePayments.GetPaymentIntentStatusAsync(
                    order.StripePaymentIntentId,
                    cancellationToken);
                if (stripeStatus == "succeeded")
                {
                    order.MarkOnlinePaymentReceived(DateTime.UtcNow);
                    AppendStatusHistory(
                        order,
                        order.Status,
                        order.ServiceFeeOnline
                            ? "Service fee received via Stripe Payment Sheet"
                            : "Online payment received via Stripe Payment Sheet");
                    settled.Add(order);
                    continue;
                }
            }

            stillUnpaid.Add(order);
        }

        foreach (var groupOrderReturn in stillUnpaid.Where(o => o.GroupOrderId is not null).ToList())
        {
            await RestoreWalletAppliedAsync(
                groupOrderReturn,
                "Wallet restored — payment was not completed",
                cancellationToken);
            groupOrderReturn.Status = OrderStatus.Cancelled;
            AppendStatusHistory(groupOrderReturn, OrderStatus.Cancelled, "Group Cart reopened — payment was not completed");
            if (groupOrderReturn.GroupOrderId is Guid reopenId)
                await ReopenGroupOrderAsync(reopenId, cancellationToken);
            stillUnpaid.Remove(groupOrderReturn);
        }

        foreach (var group in stillUnpaid.GroupBy(o => o.StoreId))
        {
            var cart = await _db.Carts
                .Include(c => c.Items)
                .FirstOrDefaultAsync(
                    c => c.CustomerId == _currentUser.UserId && c.StoreId == group.Key && c.IsActive,
                    cancellationToken);

            if (cart is not null && cart.Items.Count > 0)
                continue;

            var createdCart = cart is null;
            cart ??= new Cart
            {
                CustomerId = _currentUser.UserId,
                StoreId = group.Key,
                IsActive = true,
            };
            if (createdCart)
                _db.Carts.Add(cart);

            foreach (var line in group.First().Items.GroupBy(i => i.ProductId))
            {
                if (cart.Items.Any(i => i.ProductId == line.Key))
                    continue;
                cart.Items.Add(new CartItem
                {
                    ProductId = line.Key,
                    Quantity = line.Sum(x => x.Quantity),
                });
            }

            foreach (var order in group)
            {
                await RestoreWalletAppliedAsync(
                    order,
                    "Wallet restored — payment was not completed",
                    cancellationToken);
                order.Status = OrderStatus.Cancelled;
                AppendStatusHistory(order, OrderStatus.Cancelled, "Returned to cart — payment was not completed");
            }
        }

        if (unpaid.Count > 0)
            await _db.SaveChangesAsync(cancellationToken);

        foreach (var order in settled)
            await NotifyStoreOfPaidOrderAsync(order.Id, cancellationToken);
    }

    private async Task CancelOtherUnpaidOnlineOrdersAsync(
        Guid customerId,
        Guid storeId,
        Guid keepOrderId,
        CancellationToken cancellationToken)
    {
        var others = await _db.Orders
            .Where(o => o.CustomerId == customerId
                && o.StoreId == storeId
                && o.Id != keepOrderId
                && (o.PaymentMethod == PaymentMethod.OnlineCard || o.ServiceFeeOnline)
                && (o.PaymentStatus == PaymentStatus.Pending || o.PaymentStatus == PaymentStatus.Failed)
                && o.Status != OrderStatus.Cancelled)
            .ToListAsync(cancellationToken);

        foreach (var other in others)
        {
            await RestoreWalletAppliedAsync(
                other,
                "Wallet restored — replaced by a newer payment attempt",
                cancellationToken);
            other.Status = OrderStatus.Cancelled;
            AppendStatusHistory(other, OrderStatus.Cancelled, "Replaced after a newer payment attempt");
        }
    }

    /// <summary>
    /// Puts store-wallet credit back when an unpaid order is abandoned/replaced.
    /// Uses the full WalletAmountApplied (not fee-stripped) — this is an un-apply, not a refund.
    /// </summary>
    private async Task RestoreWalletAppliedAsync(
        Order order,
        string reason,
        CancellationToken cancellationToken)
    {
        if (order.RefundedToWallet || order.WalletAmountApplied <= 0)
            return;

        await _wallet.CreditAsync(
            order.CustomerId,
            order.StoreId,
            order.WalletAmountApplied,
            reason,
            order.Id,
            cancellationToken);
        order.RefundedToWallet = true;
    }

    private async Task CloseActiveCartAsync(
        Guid customerId,
        Guid storeId,
        CancellationToken cancellationToken)
    {
        var carts = await _db.Carts
            .Include(c => c.Items)
            .Where(c => c.CustomerId == customerId && c.StoreId == storeId && c.IsActive)
            .ToListAsync(cancellationToken);

        foreach (var cart in carts)
        {
            cart.IsActive = false;
            _db.CartItems.RemoveRange(cart.Items);
        }
    }

    public async Task<IReadOnlyList<CustomerOrderDto>> GetMyOrdersAsync(
        CancellationToken cancellationToken = default)
    {
        EnsureCustomer();

        // Do not run unpaid→cart Stripe cleanup here — it blocked the Orders tab for seconds.
        // Cart open already calls ReturnUnpaidOnlineOrdersToCartAsync.

        var orders = await _db.Orders.AsNoTracking()
            .Include(o => o.Items).ThenInclude(i => i.Product)
            .Include(o => o.Store)
            .Where(o => o.CustomerId == _currentUser.UserId)
            .Where(o => (o.PaymentMethod != PaymentMethod.OnlineCard && !o.ServiceFeeOnline)
                || o.PaymentStatus == PaymentStatus.Paid
                || o.PaymentStatus == PaymentStatus.Refunded
                || (o.ServiceFeeOnline && o.ServiceFeePaidAtUtc != null))
            .OrderByDescending(o => o.PlacedAtUtc)
            .Take(50)
            .ToListAsync(cancellationToken);

        var orderIds = orders.Select(o => o.Id).ToList();
        var returns = await _db.OrderReturnRequests.AsNoTracking()
            .Where(r => orderIds.Contains(r.OrderId))
            .OrderByDescending(r => r.CreatedAtUtc)
            .ToListAsync(cancellationToken);
        var returnByOrder = returns
            .GroupBy(r => r.OrderId)
            .ToDictionary(g => g.Key, g => g.First());

        return orders.Select(o =>
        {
            returnByOrder.TryGetValue(o.Id, out var ret);
            return ToCustomerDto(o, o.Store.Name, ret?.Status, ret?.Reason);
        }).ToList();
    }

    public async Task<CustomerSpendingDto> GetMySpendingAsync(
        DateTime? placedFromUtc,
        DateTime? placedToUtcExclusive,
        CancellationToken cancellationToken = default)
    {
        EnsureCustomer();

        var query = _db.Orders.AsNoTracking()
            .Where(o => o.CustomerId == _currentUser.UserId)
            .Where(o => o.Status != OrderStatus.Cancelled
                && o.Status != OrderStatus.Unavailable
                && o.Status != OrderStatus.Returned)
            .Where(o => !o.RefundedToWallet
                && o.PaymentStatus != PaymentStatus.Refunded
                && o.PaymentStatus != PaymentStatus.Failed)
            .Where(o => o.PaymentStatus == PaymentStatus.Paid
                || (o.PaymentStatus == PaymentStatus.NotRequired && o.Status == OrderStatus.Delivered));

        if (placedFromUtc is not null)
            query = query.Where(o => o.PlacedAtUtc != null && o.PlacedAtUtc >= placedFromUtc);
        if (placedToUtcExclusive is not null)
            query = query.Where(o => o.PlacedAtUtc != null && o.PlacedAtUtc < placedToUtcExclusive);

        var total = await query.SumAsync(o => (decimal?)o.TotalAmount, cancellationToken) ?? 0m;
        var count = await query.CountAsync(cancellationToken);
        return new CustomerSpendingDto(total, count);
    }

    public async Task<CustomerOrderDto> GetMyOrderAsync(
        Guid orderId,
        CancellationToken cancellationToken = default)
    {
        EnsureCustomer();

        var order = await _db.Orders.AsNoTracking()
            .Include(o => o.Items).ThenInclude(i => i.Product)
            .Include(o => o.Store)
            .FirstOrDefaultAsync(o => o.Id == orderId && o.CustomerId == _currentUser.UserId, cancellationToken)
            ?? throw new InvalidOperationException("Order not found.");

        var ret = await _db.OrderReturnRequests.AsNoTracking()
            .Where(r => r.OrderId == orderId)
            .OrderByDescending(r => r.CreatedAtUtc)
            .FirstOrDefaultAsync(cancellationToken);

        return ToCustomerDto(order, order.Store.Name, ret?.Status, ret?.Reason);
    }

    public async Task<IReadOnlyList<OwnerOrderDto>> ListForStoreAsync(
        Guid storeId,
        FulfillmentType? fulfillmentType = null,
        OrderStatus? status = null,
        CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);

        var orders = await OwnerOrdersQuery(storeId, fulfillmentType, status)
            .Include(o => o.Items).ThenInclude(i => i.Product)
            .Include(o => o.Customer)
            .Include(o => o.Store)
            .OrderByDescending(o => o.PlacedAtUtc)
            .Take(100)
            .ToListAsync(cancellationToken);

        return orders.Select(ToOwnerDto).ToList();
    }

    public async Task<IReadOnlyList<Guid>> ListOpenOrderIdsForStoreAsync(
        Guid storeId,
        CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);

        return await OwnerOrdersQuery(storeId, null, null)
            .OrderByDescending(o => o.PlacedAtUtc)
            .Select(o => o.Id)
            .Take(100)
            .ToListAsync(cancellationToken);
    }

    private IQueryable<Order> OwnerOrdersQuery(Guid storeId, FulfillmentType? fulfillmentType, OrderStatus? status)
    {
        var query = _db.Orders.AsNoTracking()
            .Where(o => o.StoreId == storeId)
            // Unpaid online orders stay with the customer until Stripe confirms payment.
            .Where(o => (o.PaymentMethod != PaymentMethod.OnlineCard && !o.ServiceFeeOnline)
                || o.PaymentStatus == PaymentStatus.Paid
                || o.PaymentStatus == PaymentStatus.Refunded
                || (o.ServiceFeeOnline && o.ServiceFeePaidAtUtc != null));

        if (fulfillmentType.HasValue)
            query = query.Where(o => o.FulfillmentType == fulfillmentType.Value);

        if (status.HasValue)
            query = query.Where(o => o.Status == status.Value);
        else
            query = query.Where(o => o.Status != OrderStatus.Delivered
                && o.Status != OrderStatus.Cancelled
                && o.Status != OrderStatus.Unavailable
                && o.Status != OrderStatus.Returned
                && o.Status != OrderStatus.ReturnRequested);

        return query;
    }

    public async Task<OwnerOrderDto> UpdateStatusAsync(
        Guid orderId,
        UpdateOrderStatusRequest request,
        CancellationToken cancellationToken = default)
    {
        var order = await _db.Orders
            .Include(o => o.Items)
            .Include(o => o.Customer)
            .Include(o => o.Store)
            .FirstOrDefaultAsync(o => o.Id == orderId, cancellationToken)
            ?? throw new InvalidOperationException("Order not found.");

        await _storeScope.EnsureCanAccessStoreAsync(order.StoreId, cancellationToken);
        ValidateStatusTransition(order, request.Status);

        if (request.Status == OrderStatus.Processing &&
            order.UsesOnlinePayment &&
            !order.OnlinePaymentSettled)
        {
            throw new InvalidOperationException("Cannot prepare order until online payment is received.");
        }

        if (request.Status == OrderStatus.Processing &&
            order.FulfillmentType == FulfillmentType.ThirdPartyDelivery)
        {
            await _doorDash.BookAsync(order, order.Store, order.Customer, cancellationToken);
        }

        if (request.Status == OrderStatus.Cancelled)
            await _doorDash.CancelAsync(order, cancellationToken);

        order.Status = request.Status;
        var notes = string.IsNullOrWhiteSpace(request.Notes) ? null : request.Notes.Trim();
        AppendStatusHistory(order, request.Status, notes);

        await _db.SaveChangesAsync(cancellationToken);
        await NotifyCustomerStatusAsync(order, notes, cancellationToken);
        return ToOwnerDto(order);
    }

    public async Task<OwnerOrderDto> MarkUnavailableAsync(
        Guid orderId,
        MarkOrderUnavailableRequest request,
        CancellationToken cancellationToken = default)
    {
        var order = await _db.Orders
            .Include(o => o.Items)
            .Include(o => o.Customer)
            .Include(o => o.Store)
            .FirstOrDefaultAsync(o => o.Id == orderId, cancellationToken)
            ?? throw new InvalidOperationException("Order not found.");

        await _storeScope.EnsureCanAccessStoreAsync(order.StoreId, cancellationToken);

        if (order.FulfillmentType == FulfillmentType.StorePickup)
            throw new InvalidOperationException(
                "Click and collect orders cannot be cancelled with store credit. Use Cancel (no credit) instead.");

        if (order.PaymentMethod == PaymentMethod.CashOnDelivery)
            throw new InvalidOperationException(
                "COD orders cannot be cancelled with store credit. Ask the customer to submit a photo return after delivery, or use Cancel (no credit).");

        if (order.Status is OrderStatus.Delivered or OrderStatus.Cancelled or OrderStatus.Returned or OrderStatus.Unavailable or OrderStatus.ReturnRequested)
            throw new InvalidOperationException("This order can no longer be marked unavailable.");

        var creditAmount = StoreCreditFor(order);
        if (creditAmount <= 0)
            throw new InvalidOperationException("Nothing to credit on this order.");

        await _wallet.CreditAsync(
            order.CustomerId,
            order.StoreId,
            creditAmount,
            $"Store credit — order could not be fulfilled ({order.Store.Name})",
            order.Id,
            cancellationToken);

        await _doorDash.CancelAsync(order, cancellationToken);

        order.UnavailableCreditAmount = creditAmount;
        order.RefundedToWallet = true;
        order.Status = OrderStatus.Unavailable;
        if (order.PaymentStatus is PaymentStatus.Paid or PaymentStatus.Pending)
            order.PaymentStatus = PaymentStatus.Refunded;

        var reason = string.IsNullOrWhiteSpace(request.Reason) ? null : request.Reason.Trim();
        var note = reason is null
            ? $"Unavailable — A${creditAmount:0.00} store credit issued, app service fee excluded"
            : $"Unavailable — {reason} — A${creditAmount:0.00} store credit issued, app service fee excluded";
        AppendStatusHistory(order, OrderStatus.Unavailable, note);

        await _db.SaveChangesAsync(cancellationToken);
        await NotifyCustomerStatusAsync(
            order,
            $"A${creditAmount:0.00} was added to your wallet for {order.Store.Name}. The app service fee is not included. Use it on your next order from this store.",
            cancellationToken);
        return ToOwnerDto(order);
    }

    public async Task<CustomerOrderDto> CancelMyOrderAsync(
        Guid orderId,
        CancellationToken cancellationToken = default)
    {
        EnsureCustomer();

        var order = await _db.Orders
            .Include(o => o.Items)
                .ThenInclude(i => i.Product)
            .Include(o => o.Customer)
            .Include(o => o.Store)
            .FirstOrDefaultAsync(o => o.Id == orderId && o.CustomerId == _currentUser.UserId, cancellationToken)
            ?? throw new InvalidOperationException("Order not found.");

        if (order.Status is OrderStatus.Cancelled or OrderStatus.Delivered)
            throw new InvalidOperationException("This order can no longer be cancelled.");

        if (order.Status is OrderStatus.OutForDelivery or OrderStatus.ReadyForPickup)
            throw new InvalidOperationException("This order is already on the way or ready — contact the store to cancel.");

        var beforeArrival = order.Status is not OrderStatus.Arrived;
        var unpaidOnline = order.UsesOnlinePayment
            && order.PaymentStatus is PaymentStatus.Pending or PaymentStatus.Failed;

        // Unpaid: put the exact wallet debit back. Paid: refund goods+delivery (fee excluded).
        decimal creditAmount = 0m;
        string creditNote;
        if (!order.RefundedToWallet && unpaidOnline && order.WalletAmountApplied > 0)
        {
            creditAmount = order.WalletAmountApplied;
            await _wallet.CreditAsync(
                order.CustomerId,
                order.StoreId,
                creditAmount,
                $"Wallet restored — order cancelled before payment ({order.Store.Name})",
                order.Id,
                cancellationToken);
            order.RefundedToWallet = true;
            creditNote =
                $"Cancelled by customer. A${creditAmount:0.00} wallet credit was put back for {order.Store.Name}.";
        }
        else if (beforeArrival && !order.RefundedToWallet)
        {
            creditAmount = StoreCreditFor(order);
            if (creditAmount > 0)
            {
                await _wallet.CreditAsync(
                    order.CustomerId,
                    order.StoreId,
                    creditAmount,
                    $"Store credit — order cancelled before arrival ({order.Store.Name})",
                    order.Id,
                    cancellationToken);
                order.UnavailableCreditAmount = creditAmount;
                order.RefundedToWallet = true;
                if (order.PaymentStatus is PaymentStatus.Paid or PaymentStatus.Pending)
                    order.PaymentStatus = PaymentStatus.Refunded;
            }

            creditNote = creditAmount > 0
                ? $"Cancelled by customer. A${creditAmount:0.00} store credit was added for {order.Store.Name}. The app service fee is not included."
                : "Cancelled by customer";
        }
        else
        {
            creditNote = "Cancelled by customer";
        }

        await _doorDash.CancelAsync(order, cancellationToken);

        var notes = creditNote;
        order.Status = OrderStatus.Cancelled;
        AppendStatusHistory(order, OrderStatus.Cancelled, notes);
        if (unpaidOnline && order.GroupOrderId is Guid cancelledGroupOrderId)
            await ReopenGroupOrderAsync(cancelledGroupOrderId, cancellationToken);

        (string Email, string Subject, string Body)? ownerCancelEmail = null;
        if (!unpaidOnline)
            ownerCancelEmail = await QueueOwnerCancellationNotificationAsync(order, creditAmount, cancellationToken);

        await _db.SaveChangesAsync(cancellationToken);

        if (ownerCancelEmail is { } mail)
            SendOwnerEmailInBackground(order.StoreId, order.Id, mail.Email, mail.Subject, mail.Body, "Order cancellation");

        await NotifyCustomerStatusAsync(order, notes, cancellationToken);
        return ToCustomerDto(order, order.Store.Name);
    }

    /// <summary>Money already collected for goods and delivery. The app service fee is excluded.</summary>
    private static decimal StoreCreditFor(Order order)
    {
        var collected = order.PaymentStatus == PaymentStatus.Paid
            ? order.WalletAmountApplied + order.AmountDue
            : order.WalletAmountApplied;
        return StoreCredit.ExcludingServiceFee(order.TotalAmount, order.PlatformFeeAmount, collected);
    }

    public async Task<CustomerOrderDto> RequestReturnAsync(
        Guid orderId,
        RequestOrderReturnRequest request,
        CancellationToken cancellationToken = default)
    {
        EnsureCustomer();

        var reason = (request.Reason ?? "").Trim();
        if (reason.Length < 3)
            throw new InvalidOperationException("Please provide a short reason for the return.");
        if (string.IsNullOrWhiteSpace(request.ImageUrl))
            throw new InvalidOperationException("A photo of the returned items is required.");

        var order = await _db.Orders
            .Include(o => o.Items)
                .ThenInclude(i => i.Product)
            .Include(o => o.Store)
            .FirstOrDefaultAsync(o => o.Id == orderId && o.CustomerId == _currentUser.UserId, cancellationToken)
            ?? throw new InvalidOperationException("Order not found.");

        if (order.Status != OrderStatus.Delivered)
            throw new InvalidOperationException("Only delivered orders can be returned.");

        if (order.RefundedToWallet)
            throw new InvalidOperationException("This order was already returned.");

        var existingPending = await _db.OrderReturnRequests.AnyAsync(
            r => r.OrderId == orderId && r.Status == ReturnRequestStatus.Pending,
            cancellationToken);
        if (existingPending)
            throw new InvalidOperationException("A return request is already pending for this order.");

        if (order.PaymentStatus is not PaymentStatus.Paid and not PaymentStatus.NotRequired)
            throw new InvalidOperationException("This order cannot be returned until it is paid.");

        // COD always wallets on approve; card customers may choose bank.
        var refundToWallet = order.PaymentMethod == PaymentMethod.CashOnDelivery || request.RefundToWallet;

        var returnRequest = new OrderReturnRequest
        {
            OrderId = order.Id,
            StoreId = order.StoreId,
            CustomerId = order.CustomerId,
            Reason = reason,
            ImageUrl = request.ImageUrl.Trim(),
            RefundToWallet = refundToWallet,
            Status = ReturnRequestStatus.Pending
        };
        _db.OrderReturnRequests.Add(returnRequest);

        order.Status = OrderStatus.ReturnRequested;
        AppendStatusHistory(order, OrderStatus.ReturnRequested, $"Return requested — {reason}");

        await _db.SaveChangesAsync(cancellationToken);
        await NotifyCustomerStatusAsync(
            order,
            "Return submitted — the store will review your photo and reason.",
            cancellationToken);

        return ToCustomerDto(order, order.Store.Name, ReturnRequestStatus.Pending, reason);
    }

    public async Task<IReadOnlyList<OwnerReturnRequestDto>> ListPendingReturnsAsync(
        Guid storeId,
        CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);

        var rows = await _db.OrderReturnRequests.AsNoTracking()
            .Include(r => r.Order).ThenInclude(o => o.Customer)
            .Include(r => r.Store)
            .Where(r => r.StoreId == storeId && r.Status == ReturnRequestStatus.Pending)
            .OrderByDescending(r => r.CreatedAtUtc)
            .Take(100)
            .ToListAsync(cancellationToken);

        return rows.Select(ToOwnerReturnDto).ToList();
    }

    public async Task<OwnerReturnRequestDto> ApproveReturnAsync(
        Guid returnRequestId,
        ReviewReturnRequest request,
        CancellationToken cancellationToken = default)
    {
        var row = await _db.OrderReturnRequests
            .Include(r => r.Order).ThenInclude(o => o.Items).ThenInclude(i => i.Product)
            .Include(r => r.Order).ThenInclude(o => o.Customer)
            .Include(r => r.Order).ThenInclude(o => o.Store)
            .Include(r => r.Store)
            .FirstOrDefaultAsync(r => r.Id == returnRequestId, cancellationToken)
            ?? throw new InvalidOperationException("Return request not found.");

        await _storeScope.EnsureCanAccessStoreAsync(row.StoreId, cancellationToken);

        if (row.Status != ReturnRequestStatus.Pending)
            throw new InvalidOperationException("This return request was already reviewed.");

        var order = row.Order;
        // The app service fee is never refunded once paid.
        var refundAmount = StoreCredit.ExcludingServiceFee(order.TotalAmount, order.PlatformFeeAmount, order.TotalAmount);
        if (refundAmount <= 0)
            throw new InvalidOperationException("Nothing to refund on this order.");

        var notes = string.IsNullOrWhiteSpace(request.Notes) ? null : request.Notes.Trim();
        var isCod = order.PaymentMethod == PaymentMethod.CashOnDelivery;
        var toWallet = isCod || row.RefundToWallet;

        if (toWallet)
        {
            await _wallet.CreditAsync(
                order.CustomerId,
                order.StoreId,
                refundAmount,
                $"Return credit for order at {order.Store.Name}",
                order.Id,
                cancellationToken);
            order.RefundedToWallet = true;
            order.PaymentStatus = PaymentStatus.Refunded;
            AppendStatusHistory(
                order,
                OrderStatus.Returned,
                notes is null
                    ? $"Return approved — A${refundAmount:0.00} credited to wallet"
                    : $"Return approved — {notes} — A${refundAmount:0.00} credited to wallet");
        }
        else
        {
            var walletRestore = StoreCredit.ExcludingServiceFee(
                order.TotalAmount, order.PlatformFeeAmount, order.WalletAmountApplied);
            if (walletRestore > 0)
            {
                await _wallet.CreditAsync(
                    order.CustomerId,
                    order.StoreId,
                    walletRestore,
                    $"Wallet restored on bank-refund return ({order.Store.Name})",
                    order.Id,
                    cancellationToken);
            }

            AppendStatusHistory(
                order,
                OrderStatus.Returned,
                notes is null
                    ? "Return approved — bank/card refund pending store processing"
                    : $"Return approved — {notes} — bank/card refund pending");
        }

        order.Status = OrderStatus.Returned;
        row.Status = ReturnRequestStatus.Approved;
        row.ReviewerNotes = notes;
        row.ReviewedAtUtc = DateTime.UtcNow;

        await _db.SaveChangesAsync(cancellationToken);
        await NotifyCustomerStatusAsync(
            order,
            toWallet
                ? $"Return approved — A${refundAmount:0.00} was added to your wallet for {order.Store.Name}."
                : "Return approved — the store will process your bank/card refund.",
            cancellationToken);

        return ToOwnerReturnDto(row);
    }

    public async Task<OwnerReturnRequestDto> RejectReturnAsync(
        Guid returnRequestId,
        ReviewReturnRequest request,
        CancellationToken cancellationToken = default)
    {
        var row = await _db.OrderReturnRequests
            .Include(r => r.Order).ThenInclude(o => o.Items).ThenInclude(i => i.Product)
            .Include(r => r.Order).ThenInclude(o => o.Customer)
            .Include(r => r.Order).ThenInclude(o => o.Store)
            .Include(r => r.Store)
            .FirstOrDefaultAsync(r => r.Id == returnRequestId, cancellationToken)
            ?? throw new InvalidOperationException("Return request not found.");

        await _storeScope.EnsureCanAccessStoreAsync(row.StoreId, cancellationToken);

        if (row.Status != ReturnRequestStatus.Pending)
            throw new InvalidOperationException("This return request was already reviewed.");

        var notes = string.IsNullOrWhiteSpace(request.Notes) ? null : request.Notes.Trim();
        row.Status = ReturnRequestStatus.Rejected;
        row.ReviewerNotes = notes;
        row.ReviewedAtUtc = DateTime.UtcNow;

        var order = row.Order;
        order.Status = OrderStatus.Delivered;
        AppendStatusHistory(
            order,
            OrderStatus.Delivered,
            notes is null
                ? "Return request rejected — order remains delivered"
                : $"Return request rejected — {notes}");

        await _db.SaveChangesAsync(cancellationToken);
        await NotifyCustomerStatusAsync(
            order,
            notes is null
                ? "Your return request was not approved. Contact the store if you need help."
                : $"Your return request was not approved: {notes}",
            cancellationToken);

        return ToOwnerReturnDto(row);
    }

    private async Task NotifyCustomerStatusAsync(Order order, string? notes, CancellationToken cancellationToken)
    {
        try
        {
            var storeName = order.Store?.Name
                ?? await _db.Stores.AsNoTracking()
                    .Where(s => s.Id == order.StoreId)
                    .Select(s => s.Name)
                    .FirstOrDefaultAsync(cancellationToken)
                ?? "the store";

            var (title, message) = CustomerOrderNotificationCopy.ForStatus(order, storeName, notes);
            await _customerPush.NotifyCustomerAsync(order.CustomerId, title, message, cancellationToken);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Customer order notification failed for order {OrderId}", order.Id);
        }
    }

    public async Task<OwnerOrderDto> MarkPaymentReceivedAsync(
        Guid orderId,
        MarkOrderPaymentRequest request,
        CancellationToken cancellationToken = default)
    {
        var order = await _db.Orders
            .Include(o => o.Items)
            .Include(o => o.Customer)
            .Include(o => o.Store)
            .FirstOrDefaultAsync(o => o.Id == orderId, cancellationToken)
            ?? throw new InvalidOperationException("Order not found.");

        await _storeScope.EnsureCanAccessStoreAsync(order.StoreId, cancellationToken);

        if (!request.Received)
            throw new InvalidOperationException("Use status updates to manage unpaid orders.");

        if (order.PaymentMethod == PaymentMethod.PayInStore)
        {
            order.PayInStoreReceivedAtUtc = DateTime.UtcNow;
        }
        else if (order.PaymentMethod == PaymentMethod.OnlineCard)
        {
            order.PaymentStatus = PaymentStatus.Paid;
        }
        else if (order.PaymentMethod == PaymentMethod.CashOnDelivery &&
                 order.Status == OrderStatus.Delivered &&
                 (!order.ServiceFeeOnline || order.OnlinePaymentSettled))
        {
            order.PaymentStatus = PaymentStatus.Paid;
        }
        else
        {
            throw new InvalidOperationException("Payment can be marked received for pay-in-store or paid online orders.");
        }

        await _db.SaveChangesAsync(cancellationToken);

        if (order.PaymentMethod == PaymentMethod.OnlineCard && order.PaymentStatus == PaymentStatus.Paid)
        {
            try
            {
                await NotifyStoreOfPaidOrderAsync(order.Id, cancellationToken);
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Store notify after manual payment mark failed for order {OrderId}", order.Id);
            }

            try
            {
                var (title, message) = CustomerOrderNotificationCopy.ForPayment(order, order.Store.Name);
                await _customerPush.NotifyCustomerAsync(order.CustomerId, title, message, cancellationToken);
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Payment notification failed for order {OrderId}", order.Id);
            }
        }

        return ToOwnerDto(order);
    }

    private void EnsureCustomer()
    {
        if (_currentUser.Role != UserRole.Customer)
            throw new UnauthorizedAccessException("Customer access required.");
    }

    private async Task<Cart> LoadActiveCartAsync(Guid storeId, CancellationToken cancellationToken)
    {
        return await _db.Carts
            .Include(c => c.Items)
            .FirstOrDefaultAsync(
                c => c.CustomerId == _currentUser.UserId && c.StoreId == storeId && c.IsActive,
                cancellationToken)
            ?? new Cart { StoreId = storeId, Items = [] };
    }

    private async Task<Cart> LoadGroupCheckoutCartAsync(Guid groupOrderId, Guid storeId, CancellationToken cancellationToken)
    {
        var groupOrder = await LoadPayableGroupOrderAsync(groupOrderId, storeId, cancellationToken);
        if (groupOrder.Status == GroupOrderStatus.CheckingOut && groupOrder.CheckoutUserId != _currentUser.UserId)
            throw new InvalidOperationException("Someone else is already paying for this order.");
        return CartFromGroupOrder(groupOrder);
    }

    private async Task<GroupOrder> ClaimGroupCheckoutAsync(Guid groupOrderId, Guid storeId, CancellationToken cancellationToken)
    {
        var groupOrder = await LoadPayableGroupOrderAsync(groupOrderId, storeId, cancellationToken);
        if (groupOrder.Status == GroupOrderStatus.Placed)
            throw new InvalidOperationException("This store order is already placed.");
        if (groupOrder.Status == GroupOrderStatus.CheckingOut && groupOrder.CheckoutUserId != _currentUser.UserId)
            throw new InvalidOperationException("Someone else is already paying for this order.");

        var paymentAlreadyStarted = await _db.Orders.AnyAsync(
            o => o.GroupOrderId == groupOrder.Id
                && o.Status != OrderStatus.Cancelled
                && (o.PaymentStatus == PaymentStatus.Pending || o.PaymentStatus == PaymentStatus.Failed),
            cancellationToken);
        if (paymentAlreadyStarted)
            throw new InvalidOperationException("Payment is already in progress for this order.");

        groupOrder.Status = GroupOrderStatus.CheckingOut;
        groupOrder.CheckoutUserId = _currentUser.UserId;
        groupOrder.ConcurrencyStamp = Guid.NewGuid();
        groupOrder.UpdatedAtUtc = DateTime.UtcNow;
        try
        {
            await _db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateConcurrencyException)
        {
            throw new InvalidOperationException("Someone else is already paying for this order.");
        }

        return groupOrder;
    }

    private async Task<GroupOrder> LoadPayableGroupOrderAsync(Guid groupOrderId, Guid storeId, CancellationToken cancellationToken)
    {
        var groupOrder = await _db.GroupOrders
            .Include(o => o.Group)
            .Include(o => o.Items)
            .FirstOrDefaultAsync(o => o.Id == groupOrderId, cancellationToken)
            ?? throw new InvalidOperationException("Store order not found.");

        if (groupOrder.StoreId != storeId)
            throw new InvalidOperationException("This Group Cart order is for a different store.");
        if (groupOrder.Group.IsClosed)
            throw new InvalidOperationException("This Group Cart is closed.");

        var isMember = await _db.CustomerGroupMembers.AnyAsync(
            m => m.GroupId == groupOrder.GroupId && m.UserId == _currentUser.UserId,
            cancellationToken);
        if (!isMember)
            throw new UnauthorizedAccessException("Join this Group Cart to check out.");

        var canPay = groupOrder.Group.HostUserId == _currentUser.UserId
            || groupOrder.BackupPayerUserId == _currentUser.UserId;
        if (!canPay)
            throw new InvalidOperationException("Only the host or the chosen payer can pay for this order.");

        return groupOrder;
    }

    private static Cart CartFromGroupOrder(GroupOrder groupOrder)
    {
        var cart = new Cart { StoreId = groupOrder.StoreId, Items = [] };
        foreach (var line in groupOrder.Items.GroupBy(i => i.ProductId))
        {
            cart.Items.Add(new CartItem
            {
                ProductId = line.Key,
                Quantity = line.Sum(i => i.Quantity)
            });
        }
        return cart;
    }

    private static void MarkGroupOrderPlaced(GroupOrder groupOrder, Guid orderId)
    {
        groupOrder.Status = GroupOrderStatus.Placed;
        groupOrder.CheckoutOrderId = orderId;
        groupOrder.PlacedOrderId = orderId;
        groupOrder.ConcurrencyStamp = Guid.NewGuid();
        groupOrder.UpdatedAtUtc = DateTime.UtcNow;
    }

    private async Task MarkGroupOrderPlacedAsync(Guid groupOrderId, Guid orderId, CancellationToken cancellationToken)
    {
        var groupOrder = await _db.GroupOrders.FirstOrDefaultAsync(o => o.Id == groupOrderId, cancellationToken);
        if (groupOrder is null || groupOrder.Status == GroupOrderStatus.Placed)
            return;
        MarkGroupOrderPlaced(groupOrder, orderId);
    }

    private async Task ReopenGroupOrderAsync(Guid groupOrderId, CancellationToken cancellationToken)
    {
        var groupOrder = await _db.GroupOrders.FirstOrDefaultAsync(o => o.Id == groupOrderId, cancellationToken);
        if (groupOrder is null || groupOrder.Status == GroupOrderStatus.Placed)
            return;
        groupOrder.Status = GroupOrderStatus.Open;
        groupOrder.CheckoutUserId = null;
        groupOrder.CheckoutOrderId = null;
        groupOrder.ConcurrencyStamp = Guid.NewGuid();
        groupOrder.UpdatedAtUtc = DateTime.UtcNow;
    }

    private void ValidateFulfillmentEnabled(Store store, FulfillmentType type)
    {
        var enabled = type switch
        {
            FulfillmentType.StorePickup => store.PickupEnabled,
            FulfillmentType.StoreDelivery => store.StoreDeliveryEnabled,
            FulfillmentType.ThirdPartyDelivery => _doorDash.IsConfigured && store.ThirdPartyDeliveryEnabled,
            _ => false
        };

        if (!enabled)
            throw new InvalidOperationException(
                type == FulfillmentType.ThirdPartyDelivery
                    ? "DoorDash delivery is not available at this store."
                    : $"{type} is not available at this store.");
    }

    private static void ValidatePaymentRules(
        FulfillmentType fulfillment,
        PaymentMethod payment,
        Store store)
    {
        switch (fulfillment)
        {
            case FulfillmentType.StorePickup:
                if (payment != PaymentMethod.OnlineCard)
                    throw new InvalidOperationException("Click and collect orders require online payment.");
                break;
            case FulfillmentType.ThirdPartyDelivery:
                if (payment != PaymentMethod.OnlineCard)
                    throw new InvalidOperationException("DoorDash delivery requires online payment.");
                break;
            case FulfillmentType.StoreDelivery:
                if (payment == PaymentMethod.PayInStore)
                    throw new InvalidOperationException("Store delivery cannot use pay in store.");
                if (payment == PaymentMethod.CashOnDelivery && !store.AllowCashOnDelivery)
                    throw new InvalidOperationException("Cash on delivery is not available at this store.");
                break;
        }
    }

    private static void ValidateStatusTransition(Order order, OrderStatus next)
    {
        if (next == OrderStatus.Cancelled)
            return;

        if (next == OrderStatus.Returned && order.Status == OrderStatus.Delivered)
            return;

        var allowed = order.FulfillmentType switch
        {
            FulfillmentType.StorePickup => next is OrderStatus.Confirmed or OrderStatus.ReadyForPickup
                or OrderStatus.Delivered or OrderStatus.Processing,
            FulfillmentType.StoreDelivery => next is OrderStatus.Confirmed or OrderStatus.Processing
                or OrderStatus.OutForDelivery or OrderStatus.Arrived or OrderStatus.Delivered,
            FulfillmentType.ThirdPartyDelivery => next is OrderStatus.Confirmed or OrderStatus.Processing
                or OrderStatus.OutForDelivery or OrderStatus.Arrived or OrderStatus.Delivered,
            _ => false
        };

        if (!allowed && next != order.Status)
            throw new InvalidOperationException($"Status {next} is not valid for {order.FulfillmentType}.");
    }

    private void AppendStatusHistory(Order order, OrderStatus status, string? notes)
    {
        // Always insert via DbSet — StatusHistory is often not loaded, so navigation.Add can NRE.
        _db.OrderStatusHistories.Add(new OrderStatusHistory
        {
            OrderId = order.Id,
            Status = status,
            Notes = notes
        });
    }

    private sealed record OrderLineBuild(
        Guid ProductId,
        Guid? InventoryItemId,
        int Quantity,
        decimal UnitPrice,
        decimal DiscountPercent,
        decimal DiscountedUnitPrice,
        bool IsDamaged,
        DateOnly? ExpiryDate,
        string? DamageNotes,
        string ProductName);

    private async Task<decimal> GetCartOrderValueAsync(Cart cart, CancellationToken cancellationToken)
    {
        var quoteLines = await BuildOrderLinesAsync(cart, cancellationToken);
        return quoteLines.Sum(l => l.DiscountedUnitPrice * l.Quantity);
    }

    private async Task<List<OrderLineBuild>> BuildOrderLinesAsync(
        Cart cart,
        CancellationToken cancellationToken)
    {
        var productIds = cart.Items.Select(i => i.ProductId).Distinct().ToList();
        var products = await _db.Products.AsNoTracking()
            .Where(p => productIds.Contains(p.Id))
            .ToDictionaryAsync(p => p.Id, cancellationToken);

        var inventory = await _db.Inventory
            .Where(i => productIds.Contains(i.ProductId))
            .OrderBy(i => i.ExpiryDate)
            .ToListAsync(cancellationToken);

        var lines = new List<OrderLineBuild>();

        foreach (var cartItem in cart.Items)
        {
            if (!products.TryGetValue(cartItem.ProductId, out var product))
                throw new InvalidOperationException($"Product {cartItem.ProductId} is no longer available.");

            var remaining = cartItem.Quantity;
            var lots = inventory
                .Where(i => i.ProductId == cartItem.ProductId && i.Quantity - i.ReservedQuantity > 0)
                .OrderBy(i => i.ExpiryDate);

            foreach (var lot in lots)
            {
                if (remaining <= 0) break;

                var take = Math.Min(remaining, lot.Quantity - lot.ReservedQuantity);
                if (take <= 0) continue;

                var discountPercent = lot.DiscountPercent;
                var discounted = lot.DiscountPercent > 0 ? lot.DiscountedUnitPrice : product.UnitPrice;

                lines.Add(new OrderLineBuild(
                    product.Id,
                    lot.Id,
                    take,
                    product.UnitPrice,
                    discountPercent,
                    discounted,
                    lot.IsDamaged,
                    lot.ExpiryDate,
                    lot.DamageNotes,
                    product.Name));

                remaining -= take;
            }

            if (remaining > 0)
                throw new InvalidOperationException($"Not enough stock for {product.Name}.");
        }

        return lines;
    }

    private sealed record ExpiryCheckResult(string? BlockReason);

    private Task<ExpiryCheckResult> EvaluateDeliveryExpiryAsync(
        Store store,
        Cart cart,
        CancellationToken cancellationToken,
        int? etaHoursOverride = null)
    {
        // Expiry buffer for delivery is no longer enforced for shoppers or owners.
        _ = (store, cart, cancellationToken, etaHoursOverride);
        return Task.FromResult(new ExpiryCheckResult(null));
    }

    private async Task<(string Email, string Subject, string Body)?> NotifyOwnerAsync(
        Order order,
        Store store,
        User customer,
        IReadOnlyList<OrderLineBuild> lines,
        CancellationToken cancellationToken)
    {
        var fulfillmentLabel = order.FulfillmentType switch
        {
            FulfillmentType.StorePickup => "Pickup",
            FulfillmentType.StoreDelivery => "Store delivery",
            FulfillmentType.ThirdPartyDelivery => "Third-party delivery",
            _ => "Order"
        };

        var itemLines = lines
            .GroupBy(l => l.ProductName)
            .Select(g => $"• {g.Key} × {g.Sum(x => x.Quantity)}")
            .ToList();

        var customerContact = string.Join(
            " · ",
            new[] { customer.Email, customer.PhoneNumber }.Where(s => !string.IsNullOrWhiteSpace(s)));

        var whenLine = order.FulfillmentType == FulfillmentType.StorePickup
            ? $"Pickup: {FormatStoreTime(order.PlannedPickupAtUtc, store.TimeZoneId)}"
            : $"Delivery ETA: {FormatStoreTime(order.DeliveryEtaUtc, store.TimeZoneId)}";

        var addressLine = order.FulfillmentType == FulfillmentType.StorePickup
            ? ""
            : $"Address: {FormatDeliveryAddress(order)}";

        var shortId = order.Id.ToString("N")[..8].ToUpperInvariant();
        var subject = $"New order — {store.Name} (#{shortId})";

        var message = $"""
            New NoWasteMart order for {store.Name}.
            Order: #{shortId}

            {customer.FullName} placed a {fulfillmentLabel.ToLower()} order.
            Payment: {order.PaymentMethod}
            {whenLine}
            {(string.IsNullOrWhiteSpace(addressLine) ? "" : addressLine)}

            Items:
            {string.Join(Environment.NewLine, itemLines)}

            Merchandise + delivery: A${order.TotalAmount - order.PlatformFeeAmount - order.ItemMarkupAmount:0.00}
            App service fee: A${order.PlatformFeeAmount:0.00}{(order.ServiceFeeOnline ? " (already paid online by the customer)" : "")}
            Total: A${order.TotalAmount - order.ItemMarkupAmount:0.00}{(order.ServiceFeeOnline ? $"{Environment.NewLine}Collect in cash on delivery: A${order.AmountDue:0.00}" : "")}
            {(string.IsNullOrWhiteSpace(customerContact) ? "" : $"{Environment.NewLine}Contact: {customerContact}")}
            {(string.IsNullOrWhiteSpace(order.CustomerNotes) ? "" : $"{Environment.NewLine}Note: {order.CustomerNotes}")}
            {(order.AllowBrandSubstitution ? $"{Environment.NewLine}Substitutions: OK to use another brand if unavailable" : $"{Environment.NewLine}Substitutions: Stick to the ordered brand")}
            {(order.DeliveryPreference is null ? "" : $"{Environment.NewLine}Delivery: {FormatDeliveryPreference(order)}")}

            Open the order in the owner site: https://manager.nowastemart.com
            """.Trim();

        _db.Notifications.Add(new Notification
        {
            UserId = store.OwnerId,
            Title = subject,
            Message = message,
            Type = NotificationType.OrderUpdate,
            IsRead = false,
            CreatedAtUtc = DateTime.UtcNow
        });

        var ownerEmail = await _db.Users.AsNoTracking()
            .Where(u => u.Id == store.OwnerId)
            .Select(u => u.Email)
            .FirstOrDefaultAsync(cancellationToken);

        if (string.IsNullOrWhiteSpace(ownerEmail))
        {
            _logger.LogWarning("Store {StoreId} has no owner email, so the order email was not sent.", store.Id);
            return null;
        }

        return (ownerEmail, subject, message);
    }

    private async Task SendOwnerOrderEmailAsync(
        Guid storeId,
        Guid orderId,
        string to,
        string subject,
        string body,
        CancellationToken cancellationToken)
    {
        try
        {
            var sent = await _emailSender.SendAsync(to, subject, body, cancellationToken);
            if (!sent)
                _logger.LogWarning("Order email was not sent for store {StoreId} (order {OrderId}). Mail is not configured.", storeId, orderId);
            else
                _logger.LogInformation("Order email sent for store {StoreId} (order {OrderId}).", storeId, orderId);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Order notification email failed for store {StoreId} (order {OrderId})", storeId, orderId);
        }
    }

    private async Task<(string Email, string Subject, string Body)?> QueueOwnerCancellationNotificationAsync(
        Order order,
        decimal creditAmount,
        CancellationToken cancellationToken)
    {
        var store = order.Store;
        var customer = order.Customer;
        var fulfillmentLabel = order.FulfillmentType switch
        {
            FulfillmentType.StorePickup => "Pickup",
            FulfillmentType.StoreDelivery => "Store delivery",
            FulfillmentType.ThirdPartyDelivery => "Third-party delivery",
            _ => "Order"
        };

        var itemLines = order.Items
            .GroupBy(i => i.Product?.Name ?? "Product")
            .Select(g => $"• {g.Key} × {g.Sum(x => x.Quantity)}")
            .ToList();

        var customerName = string.IsNullOrWhiteSpace(customer?.FullName) ? "A customer" : customer.FullName;
        var customerContact = string.Join(
            " · ",
            new[] { customer?.Email, customer?.PhoneNumber }.Where(s => !string.IsNullOrWhiteSpace(s)));

        var whenLine = order.FulfillmentType == FulfillmentType.StorePickup
            ? $"Scheduled pickup: {FormatStoreTime(order.PlannedPickupAtUtc, store.TimeZoneId)}"
            : $"Delivery ETA: {FormatStoreTime(order.DeliveryEtaUtc, store.TimeZoneId)}";

        var shortId = order.Id.ToString("N")[..8].ToUpperInvariant();
        var subject = $"Order cancelled by customer — {store.Name} (#{shortId})";

        var creditLine = creditAmount > 0
            ? $"Store credit issued to customer: A${creditAmount:0.00} (service fee excluded)"
            : "Store credit issued: None";

        var message = $"""
            An order for {store.Name} has been cancelled by the customer. Please do not prepare or dispatch it.

            Order: #{shortId}
            Customer: {customerName}
            Type: {fulfillmentLabel}
            Payment: {order.PaymentMethod}
            {whenLine}

            Items:
            {string.Join(Environment.NewLine, itemLines)}

            Total: A${order.TotalAmount:0.00}
            {creditLine}
            {(string.IsNullOrWhiteSpace(customerContact) ? "" : $"{Environment.NewLine}Contact: {customerContact}")}

            View orders in the owner site: https://manager.nowastemart.com
            """.Trim();

        _db.Notifications.Add(new Notification
        {
            UserId = store.OwnerId,
            Title = subject,
            Message = message,
            Type = NotificationType.OrderUpdate,
            IsRead = false,
            CreatedAtUtc = DateTime.UtcNow
        });

        var ownerEmail = await _db.Users.AsNoTracking()
            .Where(u => u.Id == store.OwnerId)
            .Select(u => u.Email)
            .FirstOrDefaultAsync(cancellationToken);

        if (string.IsNullOrWhiteSpace(ownerEmail))
        {
            _logger.LogWarning(
                "Store {StoreId} has no owner email, so the cancellation email for order {OrderId} was not sent.",
                store.Id,
                order.Id);
            return null;
        }

        return (ownerEmail, subject, message);
    }

    private void SendOwnerEmailInBackground(
        Guid storeId,
        Guid orderId,
        string to,
        string subject,
        string body,
        string label)
    {
        _ = Task.Run(async () =>
        {
            try
            {
                var sent = await _emailSender.SendAsync(to, subject, body, CancellationToken.None);
                if (!sent)
                    _logger.LogWarning("{Label} email was not sent for store {StoreId} (order {OrderId}). Mail is not configured.", label, storeId, orderId);
                else
                    _logger.LogInformation("{Label} email sent for store {StoreId} (order {OrderId}).", label, storeId, orderId);
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "{Label} email failed for store {StoreId} (order {OrderId}).", label, storeId, orderId);
            }
        });
    }

    private static string FormatStoreTime(DateTime? utc, string? timeZoneId)
    {
        if (utc is null)
            return "Not set";

        var zoneId = string.IsNullOrWhiteSpace(timeZoneId) ? "Australia/Melbourne" : timeZoneId;
        try
        {
            var zone = TimeZoneInfo.FindSystemTimeZoneById(zoneId);
            var local = TimeZoneInfo.ConvertTimeFromUtc(DateTime.SpecifyKind(utc.Value, DateTimeKind.Utc), zone);
            return local.ToString("ddd d MMM yyyy, h:mm tt");
        }
        catch (TimeZoneNotFoundException)
        {
            return utc.Value.ToString("ddd d MMM yyyy, h:mm tt") + " UTC";
        }
    }

    private static string FormatDeliveryAddress(Order order)
    {
        var parts = new[]
        {
            order.DeliveryAddressLine1,
            order.DeliveryAddressLine2,
            order.DeliveryCity,
            order.DeliveryPostalCode
        }.Where(s => !string.IsNullOrWhiteSpace(s));
        var address = string.Join(", ", parts);
        return string.IsNullOrWhiteSpace(address) ? "Not set" : address;
    }

    internal static CustomerOrderDto ToCustomerDto(
        Order order,
        string storeName,
        ReturnRequestStatus? returnRequestStatus = null,
        string? returnRequestReason = null)
    {
        // Inventory may split one cart line across FIFO lots; customers should see one row per product/price.
        var markupApplied = order.ItemMarkupAmount > 0m;
        var items = order.Items
            .GroupBy(i => new
            {
                i.ProductId,
                Name = i.Product?.Name ?? "Product",
                i.UnitPrice,
                i.DiscountedUnitPrice
            })
            .Select(g => new CustomerOrderItemDto(
                g.Key.ProductId,
                g.Key.Name,
                g.Sum(x => x.Quantity),
                markupApplied ? CustomerItemMarkup.Apply(g.Key.UnitPrice) : g.Key.UnitPrice,
                markupApplied ? CustomerItemMarkup.Apply(g.Key.DiscountedUnitPrice) : g.Key.DiscountedUnitPrice,
                g.Min(x => x.ExpiryDate)))
            .ToList();

        DeliveryAddressDto? address = order.DeliveryAddressLine1 is null
            ? null
            : new DeliveryAddressDto(
                order.DeliveryAddressLine1,
                order.DeliveryAddressLine2,
                order.DeliveryCity ?? "",
                order.DeliveryPostalCode ?? "",
                order.DeliveryPhone,
                order.DeliveryLatitude,
                order.DeliveryLongitude);

        return new CustomerOrderDto(
            order.Id,
            order.StoreId,
            storeName,
            order.FulfillmentType,
            order.PaymentMethod,
            order.PaymentStatus,
            order.Status,
            markupApplied ? order.SubtotalAmount + order.ItemMarkupAmount : order.SubtotalAmount,
            order.DiscountAmount,
            order.DeliveryFee,
            order.PlatformFeeAmount,
            order.ItemMarkupAmount,
            order.TotalAmount,
            order.WalletAmountApplied,
            order.AmountDue > 0 || order.WalletAmountApplied > 0
                ? order.AmountDue
                : order.TotalAmount,
            order.PlacedAtUtc ?? order.CreatedAtUtc,
            order.PlannedPickupAtUtc,
            order.DeliveryEtaUtc,
            order.CustomerNotes,
            order.DeliveryPreference,
            order.DeliveryPreferenceNote,
            order.AllowBrandSubstitution,
            address,
            items,
            order.PaymentStatus == PaymentStatus.Pending,
            CanRequestReturn: order.Status == OrderStatus.Delivered
                && !order.RefundedToWallet
                && order.PaymentStatus is PaymentStatus.Paid or PaymentStatus.NotRequired
                && returnRequestStatus != ReturnRequestStatus.Pending,
            order.RefundedToWallet,
            order.UnavailableCreditAmount,
            returnRequestStatus,
            returnRequestReason,
            order.ServiceFeeOnline,
            order.ServiceFeeOnline && !order.OnlinePaymentSettled
                ? order.PlatformFeeAmount + order.ItemMarkupAmount
                : 0m,
            order.ThirdPartyProvider,
            order.ThirdPartyTrackingUrl,
            order.ThirdPartySupportReference ?? order.ThirdPartyTrackingId);
    }

    private static OwnerReturnRequestDto ToOwnerReturnDto(OrderReturnRequest row)
    {
        var order = row.Order;
        var customer = order.Customer;
        return new OwnerReturnRequestDto(
            row.Id,
            row.OrderId,
            row.StoreId,
            row.Store?.Name ?? order.Store?.Name ?? "Store",
            row.CustomerId,
            customer?.FullName,
            customer?.Email,
            customer?.PhoneNumber,
            row.Reason,
            row.ImageUrl,
            row.RefundToWallet,
            row.Status,
            order.PaymentMethod,
            order.TotalAmount - order.ItemMarkupAmount,
            row.CreatedAtUtc,
            row.ReviewerNotes);
    }

    internal static OwnerOrderDto ToOwnerDto(Order order)
    {
        var storeName = order.Store?.Name ?? "Store";
        var customerDto = ToCustomerDto(order, storeName);
        var items = order.Items
            .GroupBy(i => new
            {
                i.ProductId,
                Name = i.Product?.Name ?? "Product",
                i.UnitPrice,
                i.DiscountedUnitPrice
            })
            .Select(g => new CustomerOrderItemDto(
                g.Key.ProductId,
                g.Key.Name,
                g.Sum(x => x.Quantity),
                g.Key.UnitPrice,
                g.Key.DiscountedUnitPrice,
                g.Min(x => x.ExpiryDate)))
            .ToList();

        return new OwnerOrderDto(
            customerDto.OrderId,
            customerDto.StoreId,
            customerDto.StoreName,
            customerDto.FulfillmentType,
            customerDto.PaymentMethod,
            customerDto.PaymentStatus,
            customerDto.Status,
            order.SubtotalAmount,
            order.DiscountAmount,
            customerDto.DeliveryFee,
            customerDto.PlatformFeeAmount,
            order.TotalAmount - order.ItemMarkupAmount,
            customerDto.WalletAmountApplied,
            customerDto.AmountDue,
            customerDto.PlacedAtUtc,
            customerDto.PlannedPickupAtUtc,
            customerDto.DeliveryEtaUtc,
            customerDto.CustomerNotes,
            customerDto.DeliveryPreference,
            customerDto.DeliveryPreferenceNote,
            customerDto.AllowBrandSubstitution,
            customerDto.DeliveryAddress,
            customerDto.UnavailableCreditAmount,
            order.Customer?.FullName,
            order.Customer?.Email,
            order.Customer?.PhoneNumber,
            order.PayInStoreReceivedAtUtc,
            items,
            customerDto.ThirdPartyProvider,
            customerDto.ThirdPartyTrackingUrl,
            customerDto.ThirdPartySupportReference);
    }

    private static double HaversineKm(double lat1, double lon1, double lat2, double lon2)
    {
        const double R = 6371;
        var dLat = DegreesToRadians(lat2 - lat1);
        var dLon = DegreesToRadians(lon2 - lon1);
        var a = Math.Sin(dLat / 2) * Math.Sin(dLat / 2) +
                Math.Cos(DegreesToRadians(lat1)) * Math.Cos(DegreesToRadians(lat2)) *
                Math.Sin(dLon / 2) * Math.Sin(dLon / 2);
        var c = 2 * Math.Atan2(Math.Sqrt(a), Math.Sqrt(1 - a));
        return R * c;
    }

    private static double DegreesToRadians(double degrees) => degrees * Math.PI / 180;

    private static string FormatDeliveryPreference(Order order)
    {
        var label = order.DeliveryPreference switch
        {
            DeliveryPreference.HandToMe => "Hand to me",
            DeliveryPreference.LeaveAtDoor => "Leave at door",
            DeliveryPreference.RingDoorbell => "Ring doorbell",
            DeliveryPreference.CallOnArrival => "Call on arrival",
            DeliveryPreference.Custom => "Custom",
            _ => "Delivery"
        };
        if (!string.IsNullOrWhiteSpace(order.DeliveryPreferenceNote))
            return $"{label} — {order.DeliveryPreferenceNote.Trim()}";
        return label;
    }
}
