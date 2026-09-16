using Supermarket.Domain.Enums;

namespace Supermarket.Application.Orders.Models;

public sealed record DeliveryAddressDto(
    string Line1,
    string? Line2,
    string City,
    string PostalCode,
    string? Phone,
    double? Latitude,
    double? Longitude);

public sealed record PlaceOrderRequest(
    Guid StoreId,
    FulfillmentType FulfillmentType,
    PaymentMethod PaymentMethod,
    DateTime? PlannedPickupAtUtc,
    DeliveryAddressDto? DeliveryAddress,
    string? CustomerNotes,
    bool UseWalletCredit = false,
    DeliveryPreference? DeliveryPreference = null,
    string? DeliveryPreferenceNote = null);

public sealed record CustomerOrderItemDto(
    Guid ProductId,
    string ProductName,
    int Quantity,
    decimal UnitPrice,
    decimal DiscountedUnitPrice,
    DateOnly? ExpiryDate);

public sealed record CustomerOrderDto(
    Guid OrderId,
    Guid StoreId,
    string StoreName,
    FulfillmentType FulfillmentType,
    PaymentMethod PaymentMethod,
    PaymentStatus PaymentStatus,
    OrderStatus Status,
    decimal SubtotalAmount,
    decimal DiscountAmount,
    decimal DeliveryFee,
    decimal PlatformFeeAmount,
    decimal TotalAmount,
    decimal WalletAmountApplied,
    decimal AmountDue,
    DateTime PlacedAtUtc,
    DateTime? PlannedPickupAtUtc,
    DateTime? DeliveryEtaUtc,
    string? CustomerNotes,
    DeliveryPreference? DeliveryPreference,
    string? DeliveryPreferenceNote,
    DeliveryAddressDto? DeliveryAddress,
    IReadOnlyList<CustomerOrderItemDto> Items,
    bool PaymentRequired,
    bool CanRequestReturn,
    bool RefundedToWallet,
    decimal UnavailableCreditAmount);

public sealed record FulfillmentOptionDto(
    FulfillmentType Type,
    bool Available,
    string? BlockReason,
    decimal? DeliveryFee,
    int? EtaHours,
    IReadOnlyList<PaymentMethod> AllowedPaymentMethods);

public sealed record FulfillmentOptionsDto(
    Guid StoreId,
    string StoreName,
    string? DeliveryDescription,
    IReadOnlyList<FulfillmentOptionDto> Options);

public sealed record MarkOrderUnavailableRequest(
    string? Reason);

public sealed record UpdateOrderStatusRequest(
    OrderStatus Status,
    string? Notes);

public sealed record MarkOrderPaymentRequest(
    bool Received);

public sealed record RequestOrderReturnRequest(
    bool RefundToWallet);

public sealed record OwnerOrderDto(
    Guid OrderId,
    Guid StoreId,
    string StoreName,
    FulfillmentType FulfillmentType,
    PaymentMethod PaymentMethod,
    PaymentStatus PaymentStatus,
    OrderStatus Status,
    decimal SubtotalAmount,
    decimal DiscountAmount,
    decimal DeliveryFee,
    decimal PlatformFeeAmount,
    decimal TotalAmount,
    decimal WalletAmountApplied,
    decimal AmountDue,
    DateTime PlacedAtUtc,
    DateTime? PlannedPickupAtUtc,
    DateTime? DeliveryEtaUtc,
    string? CustomerNotes,
    DeliveryPreference? DeliveryPreference,
    string? DeliveryPreferenceNote,
    DeliveryAddressDto? DeliveryAddress,
    decimal UnavailableCreditAmount,
    string? CustomerFullName,
    string? CustomerEmail,
    string? CustomerPhone,
    DateTime? PayInStoreReceivedAtUtc,
    IReadOnlyList<CustomerOrderItemDto> Items);
