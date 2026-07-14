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

    Task HandleWebhookAsync(
        string json,
        string? stripeSignature,
        CancellationToken cancellationToken = default);
}
