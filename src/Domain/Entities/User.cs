using Supermarket.Domain.Common;
using Supermarket.Domain.Enums;

namespace Supermarket.Domain.Entities;

public sealed class User : AuditableEntity
{
    public required string Email { get; set; }
    public required string PasswordHash { get; set; }
    public required string FullName { get; set; }
    public string? PhoneNumber { get; set; }
    /// <summary>Google account subject (sub) when the user signed in with Google.</summary>
    public string? GoogleSubject { get; set; }
    /// <summary>Apple account subject (sub) when the user signed in with Apple.</summary>
    public string? AppleSubject { get; set; }
    public UserRole Role { get; set; }
    public bool IsActive { get; set; } = true;

    /// <summary>When true, restock can be saved directly to the catalog DB; otherwise export-only for Idealpos.</summary>
    public bool RestockSaveToDatabaseEnabled { get; set; }

    /// <summary>Manager UI 60% background (#RRGGBB). Null = product default.</summary>
    public string? UiThemeBackground { get; set; }

    /// <summary>Manager UI 30% surface (#RRGGBB). Null = product default.</summary>
    public string? UiThemeSurface { get; set; }

    /// <summary>Manager UI 10% accent (#RRGGBB). Null = product default.</summary>
    public string? UiThemeAccent { get; set; }

    /// <summary>When true, all of this owner's stores skip the Manager subscription gate (testing / comps).</summary>
    public bool BillingExempt { get; set; }

    /// <summary>
    /// When BillingExempt, which plan to simulate. Null/empty defaults to Full Manager.
    /// Use "Presence" for Presence-only test accounts.
    /// </summary>
    public string? BillingExemptPlan { get; set; }

    /// <summary>Customer deal, cart, and shopping-list reminders. Order updates stay separate.</summary>
    public bool DealRemindersEnabled { get; set; } = true;

    public DateOnly? DealReminderMorningSentOn { get; set; }
    public DateOnly? DealReminderAfternoonSentOn { get; set; }
    public DateOnly? DealReminderEveningSentOn { get; set; }

    /// <summary>Deal used in the morning reminder, so the evening fallback can pick another.</summary>
    public Guid? DealReminderMorningProductId { get; set; }

    public ICollection<Store> Stores { get; set; } = [];
    public ICollection<Notification> Notifications { get; set; } = [];
    public ICollection<RefreshToken> RefreshTokens { get; set; } = [];
}