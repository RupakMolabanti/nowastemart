namespace Supermarket.Application.Customer.Models;

public sealed record StoreDayHoursDto(
    string Day,
    string HoursLabel,
    bool IsClosed,
    string? OpenTime = null,
    string? CloseTime = null);

public sealed record StoreDto(
    Guid StoreId,
    string Name,
    string? City,
    string? AddressLine1,
    double? Latitude,
    double? Longitude,
    double? DistanceKm,
    string? PhoneNumber = null,
    string? Description = null,
    string? PostalCode = null,
    string? LogoUrl = null,
    double DeliveryRadiusKm = 0,
    bool PickupEnabled = true,
    bool StoreDeliveryEnabled = false,
    bool? IsOpenNow = null,
    string OpenStatus = "Unknown",
    string? TodayHours = null,
    IReadOnlyList<StoreDayHoursDto>? WeeklyHours = null);
