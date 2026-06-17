namespace Supermarket.Application.Auth.Models;

public sealed record CompleteRegistrationRequest(
    string Token,
    string Password,
    string FullName,
    string? PhoneNumber);
