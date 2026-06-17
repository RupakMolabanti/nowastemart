namespace Supermarket.Application.Common.Models;

public sealed record CreateStoreRequest(
    string Name,
    string StoreCode,
    string? City = null,
    string? AddressLine1 = null,
    string? PhoneNumber = null,
    string? Description = null);
