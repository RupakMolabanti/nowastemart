using Supermarket.Domain.Enums;

namespace Supermarket.Application.Orders.Models;

public sealed record CustomerSpendingDto(decimal TotalAmount, int OrderCount);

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
    string? DeliveryPreferenceNote = null,
    bool AllowBrandSubstitution = false,
    // Cash on delivery: charge the app service fee by card now; goods and delivery are paid in cash.
    bool PayServiceFeeOnline = false,
    Guid? GroupOrderId = null);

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
    decimal ItemMarkupAmount,
    decimal TotalAmount,
    decimal WalletAmountApplied,
    decimal AmountDue,
    DateTime PlacedAtUtc,
    DateTime? PlannedPickupAtUtc,
    DateTime? DeliveryEtaUtc,
    string? CustomerNotes,
    DeliveryPreference? DeliveryPreference,
    string? DeliveryPreferenceNote,
    bool AllowBrandSubstitution,
    DeliveryAddressDto? DeliveryAddress,
    IReadOnlyList<CustomerOrderItemDto> Items,
    bool PaymentRequired,
    bool CanRequestReturn,
    bool RefundedToWallet,
    decimal UnavailableCreditAmount,
    ReturnRequestStatus? ReturnRequestStatus,
    string? ReturnRequestReason,
    bool ServiceFeeOnline = false,
    decimal OnlinePaymentAmount = 0m,
    string? ThirdPartyProvider = null,
    string? ThirdPartyTrackingUrl = null,
    string? ThirdPartySupportReference = null);

public sealed record FulfillmentOptionDto(
    FulfillmentType Type,
    bool Available,
    string? BlockReason,
    decimal? DeliveryFee,
    int? EtaHours,
    IReadOnlyList<PaymentMethod> AllowedPaymentMethods,
    string? EtaLabel = null);

public sealed record PickupHoursDayDto(
    string Day,
    string HoursLabel,
    bool IsClosed,
    string? OpenTime,
    string? CloseTime);

public sealed record FulfillmentOptionsDto(
    Guid StoreId,
    string StoreName,
    string? DeliveryDescription,
    IReadOnlyList<FulfillmentOptionDto> Options,
    IReadOnlyList<PickupHoursDayDto>? WeeklyHours = null,
    string? TodayHours = null);

public sealed record MarkOrderUnavailableRequest(
    string? Reason);

public sealed record UpdateOrderStatusRequest(
    OrderStatus Status,
    string? Notes);

public sealed record MarkOrderPaymentRequest(
    bool Received);

public sealed record RequestOrderReturnRequest(
    string Reason,
    string ImageUrl,
    bool RefundToWallet = true);

public sealed record OwnerReturnRequestDto(
    Guid ReturnRequestId,
    Guid OrderId,
    Guid StoreId,
    string StoreName,
    Guid CustomerId,
    string? CustomerFullName,
    string? CustomerEmail,
    string? CustomerPhone,
    string Reason,
    string ImageUrl,
    bool RefundToWallet,
    ReturnRequestStatus Status,
    PaymentMethod PaymentMethod,
    decimal TotalAmount,
    DateTime RequestedAtUtc,
    string? ReviewerNotes);

public sealed record ReviewReturnRequest(
    string? Notes);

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
    bool AllowBrandSubstitution,
    DeliveryAddressDto? DeliveryAddress,
    decimal UnavailableCreditAmount,
    string? CustomerFullName,
    string? CustomerEmail,
    string? CustomerPhone,
    DateTime? PayInStoreReceivedAtUtc,
    IReadOnlyList<CustomerOrderItemDto> Items,
    string? ThirdPartyProvider = null,
    string? ThirdPartyTrackingUrl = null,
    string? ThirdPartySupportReference = null);
