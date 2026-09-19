namespace Supermarket.Application.Customer.Models;

public sealed record CategoryDto(string Name, int OfferCount, string? ImageUrl = null);
