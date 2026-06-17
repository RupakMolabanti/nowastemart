namespace Supermarket.Application.Auth.Models;

public sealed record LoginRequest(string Email, string Password);