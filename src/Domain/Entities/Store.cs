using Supermarket.Domain.Common;

namespace Supermarket.Domain.Entities;

public sealed class Store : AuditableEntity
{
    public Guid OwnerId { get; set; }
    public required string Name { get; set; }
    public string? Description { get; set; }
    public string? AddressLine1 { get; set; }
    public string? City { get; set; }
    public string? PostalCode { get; set; }
    public string? LogoUrl { get; set; }
    public string? PhoneNumber { get; set; }
    public double? Latitude { get; set; }
    public double? Longitude { get; set; }
    public bool IsActive { get; set; } = true;
    public string? ExternalStoreCode { get; set; }
    public string? WooCommerceSiteUrl { get; set; }

    /// <summary>JSON map of weekday hours, e.g. {"monday":"08:00-20:00","sunday":"closed"}.</summary>
    public string? OpeningHoursJson { get; set; }

    /// <summary>IANA or Windows time zone id used for open/closed status.</summary>
    public string TimeZoneId { get; set; } = "Australia/Melbourne";

    public bool PickupEnabled { get; set; } = true;
    public bool StoreDeliveryEnabled { get; set; }
    public bool ThirdPartyDeliveryEnabled { get; set; }
    public double DeliveryRadiusKm { get; set; } = 8;
    public decimal StoreDeliveryFee { get; set; }
    public decimal StoreDeliveryMinOrder { get; set; }

    /// <summary>
    /// JSON array of order-value delivery fee brackets:
    /// [{"upToAmount":50,"fee":12.99},{"upToAmount":null,"fee":0}].
    /// Null/empty falls back to <see cref="StoreDeliveryFee"/>.
    /// </summary>
    public string? DeliveryFeeTiersJson { get; set; }

    public int StoreDeliveryEtaHours { get; set; } = 2;

    /// <summary>Local clock time (store time zone). Orders placed before this are delivered today by this time.</summary>
    public TimeSpan? DeliveryByLocalTime { get; set; }
    public int ThirdPartyDeliveryEtaHours { get; set; } = 1;
    public bool AllowCashOnDelivery { get; set; } = true;
    /// <summary>Minimum hours between expected delivery and item expiry (short-dated rule).</summary>
    public int MinExpiryBufferHoursForDelivery { get; set; } = 24;

    /// <summary>Shown to customers when choosing delivery (hours, fees, how you deliver).</summary>
    public string? StoreDeliveryDescription { get; set; }

    /// <summary>Invoice AI reads used in the current calendar month (UTC).</summary>
    public int InvoiceReadsUsedThisMonth { get; set; }

    /// <summary>UTC year-month (YYYYMM) the invoice read counter applies to.</summary>
    public int InvoiceReadsPeriodYearMonth { get; set; }

    /// <summary>AI posters generated in the current calendar month (UTC).</summary>
    public int PostersUsedThisMonth { get; set; }

    /// <summary>UTC year-month (YYYYMM) the poster counter applies to.</summary>
    public int PostersPeriodYearMonth { get; set; }

    /// <summary>When set (and recent), an image backfill job is already running for this store.</summary>
    public DateTime? ImageBackfillStartedAtUtc { get; set; }

    /// <summary>Store-local date of the last end-of-day email, so a retry does not send it twice.</summary>
    public DateOnly? EndOfDayEmailSentOn { get; set; }

    /// <summary>Stripe Connect Express account id (acct_…).</summary>
    public string? StripeConnectAccountId { get; set; }

    /// <summary>True when the connected account can accept charges (onboarding complete enough).</summary>
    public bool StripeConnectChargesEnabled { get; set; }

    /// <summary>True when Stripe can pay out to the shop bank account.</summary>
    public bool StripeConnectPayoutsEnabled { get; set; }

    /// <summary>True when the owner submitted Connect onboarding details.</summary>
    public bool StripeConnectDetailsSubmitted { get; set; }

    public DateTime? StripeConnectUpdatedAtUtc { get; set; }

    public User Owner { get; set; } = null!;
    public WooCommerceStoreConnection? WooCommerceConnection { get; set; }
    public ICollection<Product> Products { get; set; } = [];
}