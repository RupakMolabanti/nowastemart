using Stripe;

namespace Supermarket.Infrastructure.Payments;

internal static class StripeSubscriptionHelpers
{
    public static DateTime? GetCurrentPeriodEndUtc(Subscription subscription)
    {
        var end = subscription.Items?.Data?
            .Select(i => i.CurrentPeriodEnd)
            .Where(d => d != default)
            .DefaultIfEmpty(default)
            .Max() ?? default;

        return end == default ? null : DateTime.SpecifyKind(end, DateTimeKind.Utc);
    }

    public static string? GetInvoiceSubscriptionId(Invoice invoice)
        => invoice.Parent?.SubscriptionDetails?.SubscriptionId;
}