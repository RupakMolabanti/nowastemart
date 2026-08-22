using Supermarket.Application.Payments.Models;

namespace Supermarket.Application.Payments.Interfaces;

public interface IPaymentService
{
    PaymentConfigDto GetConfig();

    Task<OrderCheckoutDto> CreateOrderCheckoutAsync(
        Guid orderId,
        Guid customerId,
        string? successUrl,
        string? cancelUrl,
        CancellationToken cancellationToken = default);

    /// <summary>Creates or reuses a PaymentIntent for native Payment Sheet (mobile).</summary>
    Task<OrderPaymentSheetDto> CreateOrderPaymentSheetAsync(
        Guid orderId,
        Guid customerId,
        CancellationToken cancellationToken = default);

    Task HandleWebhookAsync(
        string json,
        string? stripeSignature,
        CancellationToken cancellationToken = default);
}
