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
}
