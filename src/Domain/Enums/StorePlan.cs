namespace Supermarket.Domain.Enums;

/// <summary>Commercial plan for a store subscription (derived from Stripe price).</summary>
public enum StorePlan
{
    None = 0,
    Presence = 1,
    FullManager = 2,
    /// <summary>Full Manager features plus a dedicated remote store assistant.</summary>
    SuperManager = 3,
}