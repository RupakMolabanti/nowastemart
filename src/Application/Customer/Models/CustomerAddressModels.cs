namespace Supermarket.Application.Customer.Models;

public sealed record CustomerAddressDto(
    Guid AddressId,
    string Label,
    string Line1,
    string? Line2,
    string City,
    string PostalCode,
    string? Phone,
    double? Latitude,
    double? Longitude,
    bool IsDefault);

public sealed record UpsertCustomerAddressRequest(
    string Label,
    string Line1,
    string? Line2,
    string City,
    string PostalCode,
    string? Phone,
    double? Latitude,
    double? Longitude,
    bool IsDefault);
