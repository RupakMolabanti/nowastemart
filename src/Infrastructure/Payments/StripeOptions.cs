namespace Supermarket.Infrastructure.Payments;

public sealed class StripeOptions
{
    public const string SectionName = "Stripe";

    public string SecretKey { get; set; } = "";
    public string PublishableKey { get; set; } = "";
    public string WebhookSecret { get; set; } = "";
    public bool Enabled { get; set; }
    public string MobileReturnUrlScheme { get; set; } = "nowastemart";
}
