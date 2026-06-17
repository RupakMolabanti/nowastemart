using Supermarket.Domain.Entities;

namespace Supermarket.Application.Common.Interfaces;

public interface IJwtTokenGenerator
{
    (string Token, DateTime ExpiresAtUtc) GenerateAccessToken(User user);
    (string Token, string Hash, DateTime ExpiresAtUtc) GenerateRefreshToken();
    string HashRefreshToken(string refreshToken);
}