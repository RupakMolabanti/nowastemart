namespace Supermarket.Application.Profile.Models;

public sealed record OwnerProfileDto(
    Guid UserId,
    string FullName,
    string Email,
    string? PhoneNumber,
    Guid? StoreId,
    string? StoreName,
    string? AddressLine1,
    string? City,
    string? PostalCode,
    string? StorePhoneNumber,
    bool RestockSaveToDatabaseEnabled,
    string? UiThemeBackground = null,
    string? UiThemeSurface = null,
    string? UiThemeAccent = null,
    string? StoreLogoUrl = null);
