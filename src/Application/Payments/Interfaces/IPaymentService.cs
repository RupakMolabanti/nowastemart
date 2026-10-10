using Supermarket.Application.Orders.Models;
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

    /// <summary>
    /// Asks Stripe whether this customer's PaymentIntent succeeded, then marks the order paid
    /// and notifies the store. Used after in-app payment so we do not wait on the webhook.
    /// </summary>
    Task<CustomerOrderDto> ConfirmOrderPaymentAsync(
        Guid orderId,
        Guid customerId,
        CancellationToken cancellationToken = default);

    Task HandleWebhookAsync(
        string json,
        string? stripeSignature,
        CancellationToken cancellationToken = default);
}
