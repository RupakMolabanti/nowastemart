namespace Supermarket.Domain.Enums;

/// <summary>Commercial plan for a store subscription (derived from Stripe price).</summary>
public enum StorePlan
{
    None = 0,
    Presence = 1,
    FullManager = 2,
}