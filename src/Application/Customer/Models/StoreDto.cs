namespace Supermarket.Application.Customer.Models;

public sealed record StoreDto(
    Guid StoreId,
    string Name,
    string? City,
    string? AddressLine1,
    double? Latitude,
    double? Longitude,
    double? DistanceKm);