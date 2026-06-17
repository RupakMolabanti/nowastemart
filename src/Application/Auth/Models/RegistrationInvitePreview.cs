namespace Supermarket.Application.Auth.Models;

public sealed record RegistrationInvitePreview(string Email, string Role, DateTime ExpiresAtUtc);
