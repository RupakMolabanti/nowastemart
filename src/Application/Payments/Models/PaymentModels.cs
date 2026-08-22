namespace Supermarket.Application.Payments.Models;

public sealed record OrderCheckoutDto(
    Guid OrderId,
    string CheckoutUrl,
    string SessionId);

public sealed record CreateOrderCheckoutRequest(
    string? SuccessUrl,
    string? CancelUrl);

public sealed record OrderPaymentSheetDto(
    Guid OrderId,
    string PaymentIntentClientSecret,
    string PaymentIntentId,
    string PublishableKey,
    decimal AmountDue);

public sealed record PaymentConfigDto(
    bool Enabled,
    string? PublishableKey);
