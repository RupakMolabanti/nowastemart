namespace Supermarket.Application.Auth.Models;

public sealed record RegisterRequest(
    string Email,
    string Password,
    string FullName,
    string? PhoneNumber,
    string Role = "Customer");