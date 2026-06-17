namespace Supermarket.Application.Common.Models;

public sealed record StoreSelectionDto(
    Guid StoreId,
    string Name,
    string? City,
    string? AddressLine1,
    string? PostalCode,
    string? PhoneNumber,
    string? LogoUrl,
    double? Latitude,
    double? Longitude);
