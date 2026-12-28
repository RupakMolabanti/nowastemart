namespace Supermarket.Application.Auth.Models;

public sealed record CurrentUserDto(
    Guid UserId,
    string FullName,
    string Email,
    string? PhoneNumber,
    string Role,
    bool DealRemindersEnabled = true);

public sealed record UpdateCurrentUserRequest(
    string FullName,
    string? PhoneNumber,
    string? Email = null);