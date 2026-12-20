using System.Collections.Concurrent;
using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Application.Delivery.Interfaces;
using Supermarket.Application.Notifications.Interfaces;
using Supermarket.Domain.Entities;
using Supermarket.Domain.Enums;

namespace Supermarket.Infrastructure.Delivery;

public sealed class DoorDashDriveService : IDoorDashDriveService
{
    public const string ProviderName = "doordash";
    private const string BusinessId = "inficart";
    private static readonly ConcurrentDictionary<string, byte> RegisteredStores = new(StringComparer.Ordinal);

    private readonly DoorDashDriveClient _client;
    private readonly DoorDashOptions _options;
    private readonly IApplicationDbContext _db;
    private readonly ICustomerPushService _customerPush;
    private readonly ILogger<DoorDashDriveService> _logger;

    public DoorDashDriveService(
        DoorDashDriveClient client,
        IOptions<DoorDashOptions> options,
        IApplicationDbContext db,
        ICustomerPushService customerPush,
        ILogger<DoorDashDriveService> logger)
    {
        _client = client;
        _options = options.Value;
        _db = db;
        _customerPush = customerPush;
        _logger = logger;
    }

    public bool IsConfigured => _options.IsConfigured;

    public async Task<DoorDashQuoteResult> QuoteAsync(
        Store store,
        string externalDeliveryId,
        DoorDashDropoffHint dropoff,
        decimal orderValueAud,
        string? dropoffGivenName,
        string? dropoffInstructions,
        bool contactless,
        CancellationToken cancellationToken = default)
    {
        EnsureConfigured();
        var pickup = RequireStorePickup(store);
        var dropoffAddress = RequireDropoffAddress(dropoff);
        await EnsureStoreRegisteredAsync(store, pickup, cancellationToken);

        var response = await _client.CreateQuoteAsync(
            BuildPayload(
                store,
                pickup,
                externalDeliveryId,
                dropoff,
                dropoffAddress,
                orderValueAud,
                dropoffGivenName,
                dropoffInstructions,
                contactless),
            cancellationToken);

        return ToResult(externalDeliveryId, response);
    }

    public async Task<DoorDashQuoteResult> BookAsync(
        Order order,
        Store store,
        User customer,
        CancellationToken cancellationToken = default)
    {
        EnsureConfigured();
        if (order.FulfillmentType != FulfillmentType.ThirdPartyDelivery)
            throw new InvalidOperationException("This order is not a DoorDash delivery.");

        var externalId = DoorDashAddress.ExternalId(order.Id);
        if (string.Equals(order.ThirdPartyQuoteId, externalId, StringComparison.OrdinalIgnoreCase)
            && !string.IsNullOrWhiteSpace(order.ThirdPartySupportReference))
        {
            return new DoorDashQuoteResult(
                externalId,
                order.DeliveryFee,
                order.ThirdPartyTrackingUrl,
                order.ThirdPartySupportReference,
                order.DeliveryEtaUtc);
        }

        var dropoff = new DoorDashDropoffHint(
            order.DeliveryAddressLine1,
            order.DeliveryAddressLine2,
            order.DeliveryCity,
            order.DeliveryPostalCode,
            order.DeliveryPhone ?? customer.PhoneNumber,
            order.DeliveryLatitude,
            order.DeliveryLongitude);

        var instructions = FormatDropoffInstructions(order);
        var contactless = order.DeliveryPreference is DeliveryPreference.LeaveAtDoor;
        var givenName = FirstName(customer.FullName);
        var orderValue = Math.Max(0m, order.SubtotalAmount - order.DiscountAmount);

        DoorDashQuoteResult quote;
        try
        {
            quote = await QuoteAsync(
                store,
                externalId,
                dropoff,
                orderValue,
                givenName,
                instructions,
                contactless,
                cancellationToken);
        }
        catch (InvalidOperationException ex) when (ex.Message.Contains("Duplicate", StringComparison.OrdinalIgnoreCase))
        {
            quote = new DoorDashQuoteResult(externalId, order.DeliveryFee, order.ThirdPartyTrackingUrl, order.ThirdPartyTrackingId, order.DeliveryEtaUtc);
        }

        DoorDashApiDelivery accepted;
        try
        {
            accepted = await _client.AcceptQuoteAsync(
                externalId,
                new
                {
                    dropoff_phone_number = DoorDashAddress.ToE164Australia(dropoff.Phone),
                    pickup_phone_number = DoorDashAddress.ToE164Australia(store.PhoneNumber),
                    order_value = ToCents(orderValue)
                },
                cancellationToken);
        }
        catch (InvalidOperationException)
        {
            accepted = await _client.GetAsync(externalId, cancellationToken);
        }

        order.ThirdPartyProvider = ProviderName;
        order.ThirdPartyQuoteId = externalId;
        order.ThirdPartyTrackingId = accepted.SupportReference ?? quote.SupportReference;
        order.ThirdPartySupportReference = accepted.SupportReference ?? quote.SupportReference;
        order.ThirdPartyTrackingUrl = CleanUrl(accepted.TrackingUrl) ?? quote.TrackingUrl;
        if (TryParseUtc(accepted.DropoffTimeEstimated, out var eta))
            order.DeliveryEtaUtc = eta;

        return ToResult(externalId, accepted);
    }

    public async Task CancelAsync(Order order, CancellationToken cancellationToken = default)
    {
        if (!IsConfigured || string.IsNullOrWhiteSpace(order.ThirdPartyQuoteId))
            return;
        if (!string.Equals(order.ThirdPartyProvider, ProviderName, StringComparison.OrdinalIgnoreCase))
            return;
        // Checkout quotes expire on their own; only a packed order has a booked DoorDash delivery.
        if (!string.Equals(order.ThirdPartyQuoteId, DoorDashAddress.ExternalId(order.Id), StringComparison.OrdinalIgnoreCase))
            return;

        try
        {
            await _client.CancelAsync(order.ThirdPartyQuoteId, cancellationToken);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "DoorDash cancel failed for order {OrderId}", order.Id);
        }
    }

    public bool IsWebhookAuthorized(string? authorizationHeader)
    {
        if (string.IsNullOrWhiteSpace(_options.WebhookUsername) || string.IsNullOrWhiteSpace(_options.WebhookPassword))
            return true;

        if (string.IsNullOrWhiteSpace(authorizationHeader) ||
            !authorizationHeader.StartsWith("Basic ", StringComparison.OrdinalIgnoreCase))
            return false;

        try
        {
            var decoded = Encoding.UTF8.GetString(Convert.FromBase64String(authorizationHeader["Basic ".Length..].Trim()));
            var expected = $"{_options.WebhookUsername}:{_options.WebhookPassword}";
            return string.Equals(decoded, expected, StringComparison.Ordinal);
        }
        catch (FormatException)
        {
            return false;
        }
    }

    public async Task ApplyWebhookAsync(string json, CancellationToken cancellationToken = default)
    {
        using var doc = JsonDocument.Parse(string.IsNullOrWhiteSpace(json) ? "{}" : json);
        var root = doc.RootElement;
        var eventName = ReadString(root, "event_name") ?? ReadString(root, "eventName");
        var delivery = root.TryGetProperty("delivery", out var nested) && nested.ValueKind == JsonValueKind.Object
            ? nested
            : root;
        var externalId = ReadString(root, "external_delivery_id")
            ?? ReadString(delivery, "external_delivery_id");
        if (string.IsNullOrWhiteSpace(externalId))
            return;

        Guid.TryParseExact(externalId, "N", out var orderIdFromDelivery);
        var order = await _db.Orders
            .Include(o => o.Store)
            .Include(o => o.Customer)
            .FirstOrDefaultAsync(
                o => o.ThirdPartyQuoteId == externalId
                     || (orderIdFromDelivery != Guid.Empty && o.Id == orderIdFromDelivery),
                cancellationToken);
        if (order is null)
        {
            _logger.LogInformation("DoorDash webhook for unknown delivery {ExternalId}", externalId);
            return;
        }

        var trackingUrl = CleanUrl(ReadString(delivery, "tracking_url") ?? ReadString(root, "tracking_url"));
        var support = ReadString(delivery, "support_reference") ?? ReadString(root, "support_reference");
        if (!string.IsNullOrWhiteSpace(trackingUrl))
            order.ThirdPartyTrackingUrl = trackingUrl;
        if (!string.IsNullOrWhiteSpace(support))
        {
            order.ThirdPartyTrackingId = support;
            order.ThirdPartySupportReference = support;
        }

        var next = MapStatus(eventName);
        if (next is OrderStatus status && order.Status != status && CanAdvance(order.Status, status))
        {
            order.Status = status;
            _db.OrderStatusHistories.Add(new OrderStatusHistory
            {
                OrderId = order.Id,
                Status = status,
                Notes = $"DoorDash {eventName}"
            });
        }
        else if (string.Equals(eventName, "DELIVERY_CANCELLED", StringComparison.OrdinalIgnoreCase)
                 && order.Status is not OrderStatus.Delivered and not OrderStatus.Cancelled)
        {
            _db.OrderStatusHistories.Add(new OrderStatusHistory
            {
                OrderId = order.Id,
                Status = order.Status,
                Notes = "DoorDash cancelled this delivery"
            });
        }

        await _db.SaveChangesAsync(cancellationToken);

        try
        {
            await _customerPush.NotifyCustomerAsync(
                order.CustomerId,
                "DoorDash update",
                CustomerCopy(eventName, order.Store?.Name ?? "the store"),
                cancellationToken);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "DoorDash customer notification failed for order {OrderId}", order.Id);
        }
    }

    private async Task EnsureStoreRegisteredAsync(
        Store store,
        (string Address, string Phone) pickup,
        CancellationToken cancellationToken)
    {
        var cacheKey = $"{store.Id:N}|{pickup.Phone}|{pickup.Address}";
        if (RegisteredStores.ContainsKey(cacheKey))
            return;

        await _client.EnsureBusinessAndStoreAsync(
            BusinessId,
            "InfiCart",
            DoorDashAddress.ExternalId(store.Id),
            store.Name,
            pickup.Phone,
            pickup.Address,
            cancellationToken);
        RegisteredStores[cacheKey] = 0;
    }

    private object BuildPayload(
        Store store,
        (string Address, string Phone) pickup,
        string externalDeliveryId,
        DoorDashDropoffHint dropoff,
        string dropoffAddress,
        decimal orderValueAud,
        string? dropoffGivenName,
        string? dropoffInstructions,
        bool contactless)
    {
        return new
        {
            external_delivery_id = externalDeliveryId,
            pickup_external_business_id = BusinessId,
            pickup_external_store_id = DoorDashAddress.ExternalId(store.Id),
            pickup_address = pickup.Address,
            pickup_business_name = store.Name,
            pickup_phone_number = pickup.Phone,
            pickup_instructions = "Collect the packed InfiCart grocery order from the store counter.",
            pickup_reference_tag = externalDeliveryId[..Math.Min(8, externalDeliveryId.Length)],
            dropoff_address = dropoffAddress,
            dropoff_phone_number = DoorDashAddress.ToE164Australia(dropoff.Phone),
            dropoff_contact_given_name = string.IsNullOrWhiteSpace(dropoffGivenName) ? "Customer" : dropoffGivenName.Trim(),
            dropoff_instructions = string.IsNullOrWhiteSpace(dropoffInstructions) ? null : dropoffInstructions.Trim(),
            dropoff_address_components = DoorDashAddress.AustraliaComponents(
                dropoff.Line1,
                dropoff.Line2,
                dropoff.City,
                dropoff.PostalCode),
            dropoff_location = dropoff.Latitude is double lat && dropoff.Longitude is double lng
                ? new { lat, lng }
                : null,
            order_value = ToCents(orderValueAud),
            contactless_dropoff = contactless,
            action_if_undeliverable = "return_to_pickup"
        };
    }

    private (string Address, string Phone) RequireStorePickup(Store store)
    {
        if (string.IsNullOrWhiteSpace(store.AddressLine1) ||
            string.IsNullOrWhiteSpace(store.City) ||
            string.IsNullOrWhiteSpace(store.PostalCode))
        {
            throw new InvalidOperationException("This store needs a street address before DoorDash can collect orders.");
        }

        if (string.IsNullOrWhiteSpace(store.PhoneNumber))
            throw new InvalidOperationException("This store needs a phone number before DoorDash can collect orders.");

        return (
            DoorDashAddress.FormatAustralia(store.AddressLine1, null, store.City, store.PostalCode),
            DoorDashAddress.ToE164Australia(store.PhoneNumber));
    }

    private static string RequireDropoffAddress(DoorDashDropoffHint dropoff)
    {
        if (string.IsNullOrWhiteSpace(dropoff.Line1) ||
            string.IsNullOrWhiteSpace(dropoff.City) ||
            string.IsNullOrWhiteSpace(dropoff.PostalCode))
        {
            throw new InvalidOperationException("Enter a delivery address to see DoorDash pricing.");
        }

        if (string.IsNullOrWhiteSpace(dropoff.Phone))
            throw new InvalidOperationException("A contact phone number is required for DoorDash delivery.");

        return DoorDashAddress.FormatAustralia(dropoff.Line1, dropoff.Line2, dropoff.City, dropoff.PostalCode);
    }

    private void EnsureConfigured()
    {
        if (!IsConfigured)
            throw new InvalidOperationException("DoorDash delivery is not configured.");
    }

    private static DoorDashQuoteResult ToResult(string externalDeliveryId, DoorDashApiDelivery response)
    {
        var feeCents = response.Fee ?? 0;
        DateTime? eta = TryParseUtc(response.DropoffTimeEstimated, out var parsed) ? parsed : null;
        return new DoorDashQuoteResult(
            externalDeliveryId,
            Math.Round(feeCents / 100m, 2, MidpointRounding.AwayFromZero),
            CleanUrl(response.TrackingUrl),
            response.SupportReference,
            eta);
    }

    private static int ToCents(decimal amount) =>
        (int)Math.Round(amount * 100m, MidpointRounding.AwayFromZero);

    private static string? CleanUrl(string? url) =>
        string.IsNullOrWhiteSpace(url) ? null : url.Trim();

    private static bool TryParseUtc(string? value, out DateTime utc)
    {
        utc = default;
        if (string.IsNullOrWhiteSpace(value) || !DateTime.TryParse(value, out var parsed))
            return false;
        utc = parsed.Kind == DateTimeKind.Unspecified
            ? DateTime.SpecifyKind(parsed, DateTimeKind.Utc)
            : parsed.ToUniversalTime();
        return true;
    }

    private static string FirstName(string? fullName)
    {
        if (string.IsNullOrWhiteSpace(fullName))
            return "Customer";
        return fullName.Trim().Split(' ', 2, StringSplitOptions.RemoveEmptyEntries)[0];
    }

    private static string? FormatDropoffInstructions(Order order)
    {
        var pref = order.DeliveryPreference switch
        {
            DeliveryPreference.HandToMe => "Hand the order to the customer.",
            DeliveryPreference.LeaveAtDoor => "Leave the order at the door.",
            DeliveryPreference.RingDoorbell => "Ring the doorbell on arrival.",
            DeliveryPreference.CallOnArrival => "Call the customer on arrival.",
            DeliveryPreference.Custom => order.DeliveryPreferenceNote,
            _ => order.DeliveryPreferenceNote
        };
        if (!string.IsNullOrWhiteSpace(order.DeliveryPreferenceNote) &&
            order.DeliveryPreference != DeliveryPreference.Custom)
            return $"{pref} {order.DeliveryPreferenceNote}".Trim();
        return pref;
    }

    private static string? ReadString(JsonElement element, string name) =>
        element.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String
            ? value.GetString()
            : null;

    private static OrderStatus? MapStatus(string? eventName) => eventName switch
    {
        "DASHER_PICKED_UP" => OrderStatus.OutForDelivery,
        "DASHER_CONFIRMED_DROPOFF_ARRIVAL" => OrderStatus.Arrived,
        "DASHER_DROPPED_OFF" => OrderStatus.Delivered,
        _ => null
    };

    private static bool CanAdvance(OrderStatus current, OrderStatus next)
    {
        if (current is OrderStatus.Cancelled or OrderStatus.Delivered or OrderStatus.Returned)
            return false;
        return next switch
        {
            OrderStatus.OutForDelivery => current is OrderStatus.Placed or OrderStatus.Confirmed or OrderStatus.Processing,
            OrderStatus.Arrived => current is OrderStatus.Processing or OrderStatus.OutForDelivery,
            OrderStatus.Delivered => current is OrderStatus.OutForDelivery or OrderStatus.Arrived or OrderStatus.Processing,
            _ => false
        };
    }

    private static string CustomerCopy(string? eventName, string storeName) => eventName switch
    {
        "DASHER_CONFIRMED" => $"A DoorDash driver is heading to {storeName}.",
        "DASHER_PICKED_UP" => $"Your {storeName} order is on the way.",
        "DASHER_CONFIRMED_DROPOFF_ARRIVAL" => "Your DoorDash driver has arrived.",
        "DASHER_DROPPED_OFF" => $"Your delivery from {storeName} has arrived.",
        "DELIVERY_CANCELLED" => "DoorDash cancelled this delivery. Contact the store for help.",
        _ => "Your DoorDash delivery was updated."
    };
}
