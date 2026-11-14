namespace Supermarket.Infrastructure.Payments;

public sealed class StripeOptions
{
    public const string SectionName = "Stripe";

    public string SecretKey { get; set; } = "";
    public string PublishableKey { get; set; } = "";
    public string WebhookSecret { get; set; } = "";
    public bool Enabled { get; set; }
    public string MobileReturnUrlScheme { get; set; } = "nowastemart";

    /// <summary>Stripe Price ID for Full Manager store subscription (AUD monthly).</summary>
    public string ManagerPriceId { get; set; } = "price_1Tyhkv2QGewTyWR7IXnuZQFV";

    public string ManagerProductId { get; set; } = "prod_Uyf5TAluSjMn3z";

    public decimal ManagerPriceAud { get; set; } = 35m;

    /// <summary>
    /// Stripe Price ID for Presence (listing) subscription. Empty until created in Stripe —
    /// Presence checkout then returns a clear configuration error.
    /// </summary>
    public string PresencePriceId { get; set; } = "";

    public string PresenceProductId { get; set; } = "";

    public decimal PresencePriceAud { get; set; } = 15m;

    /// <summary>
    /// Stripe Price ID for Super Manager (Full Manager + dedicated remote assistant).
    /// Empty until created in Stripe.
    /// </summary>
    public string SuperManagerPriceId { get; set; } = "";

    public string SuperManagerProductId { get; set; } = "";

    public decimal SuperManagerPriceAud { get; set; } = 99m;

    public string ManagerBillingSuccessUrl { get; set; } =
        "https://manager.nowastemart.com/billing?checkout=success&storeId={STORE_ID}";

    public string ManagerBillingCancelUrl { get; set; } =
        "https://manager.nowastemart.com/billing?checkout=cancel&storeId={STORE_ID}";

    public string ManagerBillingPortalReturnUrl { get; set; } =
        "https://manager.nowastemart.com/billing?storeId={STORE_ID}";

    /// <summary>
    /// After Connect onboarding, Stripe sends the owner here.
    /// Use {STORE_ID} placeholder.
    /// </summary>
    public string ConnectReturnUrl { get; set; } =
        "https://manager.nowastemart.com/payouts?storeId={STORE_ID}&connect=return";

    /// <summary>
    /// If the Account Link expires, Stripe sends the owner here so we can mint a fresh link.
    /// </summary>
    public string ConnectRefreshUrl { get; set; } =
        "https://manager.nowastemart.com/payouts?storeId={STORE_ID}&connect=refresh";

    /// <summary>
    /// Comma/semicolon-separated owner emails that skip Manager subscription (testing).
    /// Also honored when User.BillingExempt is true.
    /// </summary>
    public string BillingExemptEmails { get; set; } = "";
}