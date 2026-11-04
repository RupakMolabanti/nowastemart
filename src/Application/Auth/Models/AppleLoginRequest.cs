namespace Supermarket.Application.Auth.Models;

public sealed record AppleLoginRequest(
    string IdentityToken,
    string? FullName = null,
    string? Email = null);