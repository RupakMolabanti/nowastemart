using Microsoft.Extensions.Options;
using Stripe;

namespace Supermarket.Infrastructure.Payments;

public sealed class StripePaymentLookup : Application.Payments.Interfaces.IStripePaymentLookup
{
    private readonly StripeOptions _options;

    public StripePaymentLookup(IOptions<StripeOptions> options)
    {
        _options = options.Value;
    }

    public async Task<string?> GetPaymentIntentStatusAsync(
        string paymentIntentId,
        CancellationToken cancellationToken = default)
    {
        if (!_options.Enabled || string.IsNullOrWhiteSpace(_options.SecretKey) || string.IsNullOrWhiteSpace(paymentIntentId))
            return null;

        try
        {
            StripeConfiguration.ApiKey = _options.SecretKey;
            var intent = await new PaymentIntentService().GetAsync(paymentIntentId, cancellationToken: cancellationToken);
            return intent.Status;
        }
        catch (StripeException)
        {
            return null;
        }
    }
}
