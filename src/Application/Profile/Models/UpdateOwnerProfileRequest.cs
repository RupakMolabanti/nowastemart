namespace Supermarket.Application.Profile.Models;

public sealed class UpdateOwnerProfileRequest
{
    public required string FullName { get; set; }
    public required string Email { get; set; }
    public string? PhoneNumber { get; set; }
    public string? StoreName { get; set; }
    public string? AddressLine1 { get; set; }
    public string? City { get; set; }
    public string? PostalCode { get; set; }
    public string? StorePhoneNumber { get; set; }
    public bool RestockSaveToDatabaseEnabled { get; set; }

    /// <summary>Manager UI 60% background (#RRGGBB). Empty/null clears to default.</summary>
    public string? UiThemeBackground { get; set; }

    /// <summary>Manager UI 30% surface (#RRGGBB). Empty/null clears to default.</summary>
    public string? UiThemeSurface { get; set; }

    /// <summary>Manager UI 10% accent (#RRGGBB). Empty/null clears to default.</summary>
    public string? UiThemeAccent { get; set; }

    /// <summary>Public URL for the store logo shown in Manager sidebar. Empty clears.</summary>
    public string? StoreLogoUrl { get; set; }
}
