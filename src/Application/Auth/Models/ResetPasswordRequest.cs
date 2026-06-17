namespace Supermarket.Application.Auth.Models;

public sealed record ResetPasswordRequest(string Token, string NewPassword);
