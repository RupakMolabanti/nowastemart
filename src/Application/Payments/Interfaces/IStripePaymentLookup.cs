namespace Supermarket.Application.Payments.Interfaces;

public interface IStripePaymentLookup
{
    /// <summary>
    /// Stripe PaymentIntent status such as succeeded, or null when Stripe cannot be checked.
    /// </summary>
    Task<string?> GetPaymentIntentStatusAsync(string paymentIntentId, CancellationToken cancellationToken = default);
}
