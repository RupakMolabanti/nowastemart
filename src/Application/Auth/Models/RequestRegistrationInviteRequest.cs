namespace Supermarket.Application.Auth.Models;

public sealed record RequestRegistrationInviteRequest(string Email, string Role = "Owner");
