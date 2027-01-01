using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Stripe;
using Stripe.Checkout;
using Supermarket.Application.Billing.Interfaces;
using Supermarket.Application.Billing.Models;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Application.Notifications.Interfaces;
using Supermarket.Application.Orders.Interfaces;
using Supermarket.Application.Orders.Models;
using Supermarket.Application.Payments.Interfaces;
using Supermarket.Application.Payments.Models;
using Supermarket.Domain.Enums;
using Supermarket.Infrastructure.Notifications;

namespace Supermarket.Infrastructure.Payments;

public sealed class StripePaymentService : IPaymentService
{
    private readonly IApplicationDbContext _db;
    private readonly StripeOptions _options;
    private readonly ICustomerPushService _customerPush;
    private readonly IOwnerBillingService _billing;
    private readonly IStripeConnectService _connect;
    private readonly IOrderService _orders;
    private readonly ILogger<StripePaymentService> _logger;

    public StripePaymentService(
        IApplicationDbContext db,
        IOptions<StripeOptions> options,
        ICustomerPushService customerPush,
        IOwnerBillingService billing,
        IStripeConnectService connect,
        IOrderService orders,
        ILogger<StripePaymentService> logger)
    {
        _db = db;
        _options = options.Value;
        _customerPush = customerPush;
        _billing = billing;
        _connect = connect;
        _orders = orders;
        _logger = logger;
    }

    public PaymentConfigDto GetConfig()
    {
        if (!_options.Enabled || string.IsNullOrWhiteSpace(_options.PublishableKey))
            return new PaymentConfigDto(false, null);

        return new PaymentConfigDto(true, _options.PublishableKey);
    }

    public async Task<OrderCheckoutDto> CreateOrderCheckoutAsync(
        Guid orderId,
        Guid customerId,
        string? successUrl,
        string? cancelUrl,
        CancellationToken cancellationToken = default)
    {
        EnsureConfigured();

        var order = await _db.Orders
            .Include(o => o.Store)
            .FirstOrDefaultAsync(o => o.Id == orderId && o.CustomerId == customerId, cancellationToken)
            ?? throw new InvalidOperationException("Order not found.");

        if (!order.UsesOnlinePayment)
            throw new InvalidOperationException("This order does not require online payment.");

        if (order.OnlinePaymentSettled)
            throw new InvalidOperationException("This order is already paid.");

        var chargeAmount = order.OnlineChargeAmount;

        if (chargeAmount < 0.50m)
            throw new InvalidOperationException(
                chargeAmount <= 0
                    ? "This order is fully covered by wallet credit — no card payment needed."
                    : "Order total is below the minimum online payment amount.");

        var resolvedSuccess = ResolveReturnUrl(successUrl, orderId, "success");
        var resolvedCancel = ResolveReturnUrl(cancelUrl, orderId, "cancel");

        StripeConfiguration.ApiKey = _options.SecretKey;

        var amountCents = (long)Math.Round(chargeAmount * 100m, MidpointRounding.AwayFromZero);
        // COD service fee is charged to the platform in full (no transfer to the store).
        var feeCents = order.ServiceFeeOnline ? 0 : ApplicationFeeCents(order.PlatformFeeAmount + order.ItemMarkupAmount, amountCents);
        var sessionOptions = new SessionCreateOptions
        {
            Mode = "payment",
            SuccessUrl = resolvedSuccess,
            CancelUrl = resolvedCancel,
            ClientReferenceId = order.Id.ToString(),
            CustomerEmail = await _db.Users.AsNoTracking()
                .Where(u => u.Id == customerId)
                .Select(u => u.Email)
                .FirstOrDefaultAsync(cancellationToken),
            Metadata = new Dictionary<string, string>
            {
                ["order_id"] = order.Id.ToString(),
                ["store_id"] = order.StoreId.ToString(),
            },
            LineItems =
            [
                new SessionLineItemOptions
                {
                    Quantity = 1,
                    PriceData = new SessionLineItemPriceDataOptions
                    {
                        Currency = "aud",
                        UnitAmount = amountCents,
                        ProductData = new SessionLineItemPriceDataProductDataOptions
                        {
                            Name = order.ServiceFeeOnline
                                ? $"NoWasteMart service fee · {order.Store.Name}"
                                : $"NoWasteMart order · {order.Store.Name}",
                            Description = $"Order {order.Id.ToString("N")[..8].ToUpperInvariant()}",
                        },
                    },
                },
            ],
        };

        if (!order.ServiceFeeOnline)
            ApplyDestinationCharge(sessionOptions, order.Store, feeCents);

        var sessionService = new SessionService();
        var session = await sessionService.CreateAsync(sessionOptions, cancellationToken: cancellationToken);

        if (string.IsNullOrWhiteSpace(session.Url))
            throw new InvalidOperationException("Stripe checkout session could not be created.");

        order.StripeCheckoutSessionId = session.Id;
        await _db.SaveChangesAsync(cancellationToken);

        return new OrderCheckoutDto(order.Id, session.Url, session.Id);
    }

    public async Task<OrderPaymentSheetDto> CreateOrderPaymentSheetAsync(
        Guid orderId,
        Guid customerId,
        CancellationToken cancellationToken = default)
    {
        EnsureConfigured();

        if (string.IsNullOrWhiteSpace(_options.PublishableKey))
            throw new InvalidOperationException("Stripe publishable key is not configured.");

        var order = await _db.Orders
            .Include(o => o.Store)
            .FirstOrDefaultAsync(o => o.Id == orderId && o.CustomerId == customerId, cancellationToken)
            ?? throw new InvalidOperationException("Order not found.");

        if (!order.UsesOnlinePayment)
            throw new InvalidOperationException("This order does not require online payment.");

        if (order.OnlinePaymentSettled)
            throw new InvalidOperationException("This order is already paid.");

        var chargeAmount = order.OnlineChargeAmount;

        if (chargeAmount < 0.50m)
            throw new InvalidOperationException(
                chargeAmount <= 0
                    ? "This order is fully covered by wallet credit — no card payment needed."
                    : "Order total is below the minimum online payment amount.");

        StripeConfiguration.ApiKey = _options.SecretKey;
        var amountCents = (long)Math.Round(chargeAmount * 100m, MidpointRounding.AwayFromZero);
        // COD service fee is charged to the platform in full (no transfer to the store).
        var feeCents = order.ServiceFeeOnline ? 0 : ApplicationFeeCents(order.PlatformFeeAmount + order.ItemMarkupAmount, amountCents);
        var intentService = new PaymentIntentService();

        var email = await _db.Users.AsNoTracking()
            .Where(u => u.Id == customerId)
            .Select(u => u.Email)
            .FirstOrDefaultAsync(cancellationToken);

        var metadata = new Dictionary<string, string>
        {
            ["order_id"] = order.Id.ToString(),
            ["store_id"] = order.StoreId.ToString(),
        };

        var connectDestination = order.ServiceFeeOnline ? null : ReadyConnectAccountId(order.Store);

        // Reuse an open PaymentIntent when amount still matches and Connect destination is unchanged.
        if (!string.IsNullOrWhiteSpace(order.StripePaymentIntentId))
        {
            try
            {
                var existing = await intentService.GetAsync(
                    order.StripePaymentIntentId,
                    cancellationToken: cancellationToken);

                if (existing.Status == "succeeded")
                {
                    await MarkOrderPaidFromPaymentIntentAsync(existing, cancellationToken);
                    throw new InvalidOperationException("This order is already paid.");
                }

                var reusable = existing.Status is "requires_payment_method"
                    or "requires_confirmation"
                    or "requires_action";

                var existingDest = existing.TransferData?.DestinationId;
                var destMatches = string.Equals(existingDest ?? "", connectDestination ?? "", StringComparison.Ordinal);

                if (reusable && existing.Amount == amountCents && destMatches &&
                    !string.IsNullOrWhiteSpace(existing.ClientSecret))
                {
                    return new OrderPaymentSheetDto(
                        order.Id,
                        existing.ClientSecret,
                        existing.Id,
                        _options.PublishableKey,
                        chargeAmount);
                }

                if (reusable)
                {
                    await intentService.CancelAsync(
                        existing.Id,
                        cancellationToken: cancellationToken);
                }
            }
            catch (StripeException ex)
            {
                _logger.LogWarning(ex, "Could not reuse PaymentIntent {IntentId}", order.StripePaymentIntentId);
            }
        }

        var intentOptions = new PaymentIntentCreateOptions
        {
            Amount = amountCents,
            Currency = "aud",
            // Card covers the in-app form plus Apple Pay and Google Pay.
            // Leaving every automatic method on makes the payment page wait on each option.
            PaymentMethodTypes = ["card"],
            ReceiptEmail = string.IsNullOrWhiteSpace(email) ? null : email,
            Description = order.ServiceFeeOnline
                ? $"NoWasteMart service fee · {order.Store.Name}"
                : $"NoWasteMart order · {order.Store.Name}",
            Metadata = metadata,
        };
        if (!order.ServiceFeeOnline)
            ApplyDestinationCharge(intentOptions, order.Store, feeCents);

        var intent = await intentService.CreateAsync(intentOptions, cancellationToken: cancellationToken);

        if (string.IsNullOrWhiteSpace(intent.ClientSecret))
            throw new InvalidOperationException("Stripe PaymentIntent client secret was missing.");

        order.StripePaymentIntentId = intent.Id;
        await _db.SaveChangesAsync(cancellationToken);

        return new OrderPaymentSheetDto(
            order.Id,
            intent.ClientSecret,
            intent.Id,
            _options.PublishableKey,
            chargeAmount);
    }

    public async Task<CustomerOrderDto> ConfirmOrderPaymentAsync(
        Guid orderId,
        Guid customerId,
        CancellationToken cancellationToken = default)
    {
        EnsureConfigured();

        var order = await _db.Orders
            .FirstOrDefaultAsync(o => o.Id == orderId && o.CustomerId == customerId, cancellationToken)
            ?? throw new InvalidOperationException("Order not found.");

        if (order.UsesOnlinePayment
            && !order.OnlinePaymentSettled
            && order.PaymentStatus != PaymentStatus.Paid
            && order.PaymentStatus != PaymentStatus.Refunded
            && !string.IsNullOrWhiteSpace(order.StripePaymentIntentId))
        {
            StripeConfiguration.ApiKey = _options.SecretKey;
            var intent = await new PaymentIntentService().GetAsync(
                order.StripePaymentIntentId,
                cancellationToken: cancellationToken);

            intent = await WaitForTerminalPaymentAsync(intent, cancellationToken);
            if (intent.Status is "succeeded" or "requires_capture")
            {
                if (intent.Status == "requires_capture")
                {
                    intent = await new PaymentIntentService().CaptureAsync(
                        intent.Id,
                        cancellationToken: cancellationToken);
                }

                if (intent.Status == "succeeded")
                    await MarkOrderPaidFromPaymentIntentAsync(intent, cancellationToken);
            }
        }

        if (order.OnlinePaymentSettled)
            await _orders.NotifyStoreOfPaidOrderAsync(order.Id, cancellationToken);

        return await _orders.GetMyOrderAsync(orderId, cancellationToken);
    }

    public async Task HandleWebhookAsync(
        string json,
        string? stripeSignature,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(_options.WebhookSecret))
        {
            _logger.LogWarning("Stripe webhook received but WebhookSecret is not configured.");
            return;
        }

        if (string.IsNullOrWhiteSpace(stripeSignature))
            throw new InvalidOperationException("Missing Stripe-Signature header.");

        var stripeEvent = EventUtility.ConstructEvent(json, stripeSignature, _options.WebhookSecret);

        switch (stripeEvent.Type)
        {
            case EventTypes.CheckoutSessionCompleted:
                if (stripeEvent.Data.Object is Session session)
                {
                    if (string.Equals(session.Mode, "subscription", StringComparison.OrdinalIgnoreCase)
                        || (session.Metadata is not null
                            && session.Metadata.TryGetValue("purpose", out var purpose)
                            && (purpose == "manager_subscription" || purpose == "store_subscription")))
                    {
                        Guid? storeId = null;
                        Guid? ownerId = null;
                        if (session.Metadata is not null)
                        {
                            if (session.Metadata.TryGetValue("store_id", out var storeRaw)
                                && Guid.TryParse(storeRaw, out var sid))
                                storeId = sid;
                            if (session.Metadata.TryGetValue("owner_id", out var ownerRaw)
                                && Guid.TryParse(ownerRaw, out var oid))
                                ownerId = oid;
                        }

                        if (storeId is null
                            && !string.IsNullOrWhiteSpace(session.ClientReferenceId)
                            && Guid.TryParse(session.ClientReferenceId, out var refStoreId))
                        {
                            storeId = refStoreId;
                        }

                        await _billing.ApplyCheckoutCompletedAsync(
                            new OwnerBillingCheckoutCompleted(
                                session.Id,
                                session.CustomerId,
                                session.SubscriptionId,
                                storeId,
                                ownerId),
                            cancellationToken);
                    }
                    else
                    {
                        await MarkOrderPaidFromCheckoutAsync(session, cancellationToken);
                    }
                }
                break;
            case EventTypes.CustomerSubscriptionCreated:
            case EventTypes.CustomerSubscriptionUpdated:
            case EventTypes.CustomerSubscriptionDeleted:
                if (stripeEvent.Data.Object is Subscription subscription)
                {
                    Guid? storeId = null;
                    if (subscription.Metadata.TryGetValue("store_id", out var storeRaw)
                        && Guid.TryParse(storeRaw, out var sid))
                        storeId = sid;

                    await _billing.ApplySubscriptionSnapshotAsync(
                        new OwnerBillingSubscriptionSnapshot(
                            subscription.Id,
                            subscription.Status,
                            subscription.CustomerId,
                            subscription.Items?.Data?.FirstOrDefault()?.Price?.Id,
                            StripeSubscriptionHelpers.GetCurrentPeriodEndUtc(subscription),
                            storeId),
                        cancellationToken);
                }
                break;
            case EventTypes.InvoicePaid:
            case EventTypes.InvoicePaymentFailed:
                if (stripeEvent.Data.Object is Invoice invoice)
                {
                    var invoiceSubscriptionId = StripeSubscriptionHelpers.GetInvoiceSubscriptionId(invoice);
                    if (string.IsNullOrWhiteSpace(invoiceSubscriptionId))
                        break;

                    StripeConfiguration.ApiKey = _options.SecretKey;
                    var sub = await new SubscriptionService().GetAsync(
                        invoiceSubscriptionId,
                        cancellationToken: cancellationToken);
                    Guid? storeId = null;
                    if (sub.Metadata.TryGetValue("store_id", out var storeRaw)
                        && Guid.TryParse(storeRaw, out var sid))
                        storeId = sid;

                    var status = stripeEvent.Type == EventTypes.InvoicePaymentFailed
                        ? "past_due"
                        : sub.Status;

                    await _billing.ApplySubscriptionSnapshotAsync(
                        new OwnerBillingSubscriptionSnapshot(
                            sub.Id,
                            status,
                            sub.CustomerId,
                            sub.Items?.Data?.FirstOrDefault()?.Price?.Id,
                            StripeSubscriptionHelpers.GetCurrentPeriodEndUtc(sub),
                            storeId),
                        cancellationToken);
                }
                break;
            case EventTypes.PaymentIntentSucceeded:
                if (stripeEvent.Data.Object is PaymentIntent paidIntent)
                    await MarkOrderPaidFromPaymentIntentAsync(paidIntent, cancellationToken);
                break;
            case EventTypes.PaymentIntentPaymentFailed:
                if (stripeEvent.Data.Object is PaymentIntent intent)
                    await MarkOrderPaymentFailedAsync(intent, cancellationToken);
                break;
            case EventTypes.AccountUpdated:
                if (stripeEvent.Data.Object is Account account && !string.IsNullOrWhiteSpace(account.Id))
                    await _connect.SyncAccountByStripeIdAsync(account.Id, cancellationToken);
                break;
        }
    }

    private async Task MarkOrderPaidFromCheckoutAsync(Session session, CancellationToken cancellationToken)
    {
        var order = await FindOrderForSessionAsync(session, cancellationToken);
        if (order is null)
        {
            _logger.LogWarning("Checkout session {SessionId} could not be matched to an order.", session.Id);
            return;
        }

        if (order.OnlinePaymentSettled)
            return;

        order.MarkOnlinePaymentReceived(DateTime.UtcNow);
        order.StripeCheckoutSessionId = session.Id;
        order.StripePaymentIntentId = session.PaymentIntentId;
        _db.OrderStatusHistories.Add(new Domain.Entities.OrderStatusHistory
        {
            OrderId = order.Id,
            Status = order.Status,
            Notes = order.ServiceFeeOnline
                ? "Service fee received via Stripe"
                : "Online payment received via Stripe",
        });

        await _db.SaveChangesAsync(cancellationToken);
        await NotifyCustomerAndStoreAfterPaymentAsync(order, cancellationToken);
    }

    private static async Task<PaymentIntent> WaitForTerminalPaymentAsync(
        PaymentIntent intent,
        CancellationToken cancellationToken)
    {
        var service = new PaymentIntentService();
        for (var attempt = 0; attempt < 4 && intent.Status == "processing"; attempt++)
        {
            await Task.Delay(TimeSpan.FromSeconds(1), cancellationToken);
            intent = await service.GetAsync(intent.Id, cancellationToken: cancellationToken);
        }

        return intent;
    }

    private async Task MarkOrderPaidFromPaymentIntentAsync(PaymentIntent intent, CancellationToken cancellationToken)
    {
        var order = await FindOrderForPaymentIntentAsync(intent, cancellationToken);
        if (order is null)
        {
            _logger.LogWarning("PaymentIntent {IntentId} could not be matched to an order.", intent.Id);
            return;
        }

        if (order.OnlinePaymentSettled)
            return;

        order.MarkOnlinePaymentReceived(DateTime.UtcNow);
        order.StripePaymentIntentId = intent.Id;
        _db.OrderStatusHistories.Add(new Domain.Entities.OrderStatusHistory
        {
            OrderId = order.Id,
            Status = order.Status,
            Notes = order.ServiceFeeOnline
                ? "Service fee received via Stripe Payment Sheet"
                : "Online payment received via Stripe Payment Sheet",
        });

        await _db.SaveChangesAsync(cancellationToken);
        await NotifyCustomerAndStoreAfterPaymentAsync(order, cancellationToken);
    }

    private async Task NotifyCustomerAndStoreAfterPaymentAsync(
        Domain.Entities.Order order,
        CancellationToken cancellationToken)
    {
        try
        {
            await _orders.NotifyStoreOfPaidOrderAsync(order.Id, cancellationToken);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Store notify after payment failed for order {OrderId}", order.Id);
        }

        try
        {
            var storeName = await _db.Stores.AsNoTracking()
                .Where(s => s.Id == order.StoreId)
                .Select(s => s.Name)
                .FirstOrDefaultAsync(cancellationToken) ?? "the store";
            var (title, message) = CustomerOrderNotificationCopy.ForPayment(order, storeName);
            await _customerPush.NotifyCustomerAsync(order.CustomerId, title, message, cancellationToken);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Payment success notification failed for order {OrderId}", order.Id);
        }
    }

    private async Task MarkOrderPaymentFailedAsync(PaymentIntent intent, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(intent.Id))
            return;

        var order = await FindOrderForPaymentIntentAsync(intent, cancellationToken);
        if (order is null || order.OnlinePaymentSettled || order.PaymentStatus == PaymentStatus.Paid)
            return;

        order.PaymentStatus = PaymentStatus.Failed;
        order.StripePaymentIntentId = intent.Id;
        await _db.SaveChangesAsync(cancellationToken);
    }

    private async Task<Domain.Entities.Order?> FindOrderForPaymentIntentAsync(
        PaymentIntent intent,
        CancellationToken cancellationToken)
    {
        if (!string.IsNullOrWhiteSpace(intent.Id))
        {
            var byIntent = await _db.Orders
                .FirstOrDefaultAsync(o => o.StripePaymentIntentId == intent.Id, cancellationToken);
            if (byIntent is not null)
                return byIntent;
        }

        if (intent.Metadata is not null
            && intent.Metadata.TryGetValue("order_id", out var orderIdRaw)
            && Guid.TryParse(orderIdRaw, out var orderId))
        {
            return await _db.Orders.FirstOrDefaultAsync(o => o.Id == orderId, cancellationToken);
        }

        return null;
    }

    private async Task<Domain.Entities.Order?> FindOrderForSessionAsync(
        Session session,
        CancellationToken cancellationToken)
    {
        if (!string.IsNullOrWhiteSpace(session.Id))
        {
            var bySession = await _db.Orders
                .FirstOrDefaultAsync(o => o.StripeCheckoutSessionId == session.Id, cancellationToken);
            if (bySession is not null)
                return bySession;
        }

        if (session.Metadata.TryGetValue("order_id", out var orderIdRaw) &&
            Guid.TryParse(orderIdRaw, out var orderId))
        {
            return await _db.Orders.FirstOrDefaultAsync(o => o.Id == orderId, cancellationToken);
        }

        if (!string.IsNullOrWhiteSpace(session.ClientReferenceId) &&
            Guid.TryParse(session.ClientReferenceId, out var referenceOrderId))
        {
            return await _db.Orders.FirstOrDefaultAsync(o => o.Id == referenceOrderId, cancellationToken);
        }

        return null;
    }

    private string ResolveReturnUrl(string? requested, Guid orderId, string outcome)
    {
        if (!string.IsNullOrWhiteSpace(requested))
            return requested.Trim();

        var scheme = string.IsNullOrWhiteSpace(_options.MobileReturnUrlScheme)
            ? "nowastemart"
            : _options.MobileReturnUrlScheme.Trim();

        return $"{scheme}://payment/{outcome}?orderId={orderId}";
    }

    private static string? ReadyConnectAccountId(Domain.Entities.Store store)
    {
        if (string.IsNullOrWhiteSpace(store.StripeConnectAccountId) || !store.StripeConnectChargesEnabled)
            return null;
        return store.StripeConnectAccountId;
    }

    private static long ApplicationFeeCents(decimal platformFeeAud, long amountCents)
    {
        var feeCents = (long)Math.Round(Math.Max(0m, platformFeeAud) * 100m, MidpointRounding.AwayFromZero);
        if (amountCents <= 1)
            return 0;
        return Math.Clamp(feeCents, 0, amountCents - 1);
    }

    private static void ApplyDestinationCharge(SessionCreateOptions options, Domain.Entities.Store store, long feeCents)
    {
        var destination = ReadyConnectAccountId(store);
        if (destination is null)
            return;

        options.PaymentIntentData ??= new SessionPaymentIntentDataOptions();
        options.PaymentIntentData.TransferData = new SessionPaymentIntentDataTransferDataOptions
        {
            Destination = destination,
        };
        if (feeCents > 0)
            options.PaymentIntentData.ApplicationFeeAmount = feeCents;
    }

    private static void ApplyDestinationCharge(PaymentIntentCreateOptions options, Domain.Entities.Store store, long feeCents)
    {
        var destination = ReadyConnectAccountId(store);
        if (destination is null)
            return;

        options.TransferData = new PaymentIntentTransferDataOptions
        {
            Destination = destination,
        };
        if (feeCents > 0)
            options.ApplicationFeeAmount = feeCents;
    }

    private void EnsureConfigured()
    {
        if (!_options.Enabled)
            throw new InvalidOperationException("Online payments are not enabled.");

        if (string.IsNullOrWhiteSpace(_options.SecretKey))
            throw new InvalidOperationException("Stripe secret key is not configured.");
    }
}
