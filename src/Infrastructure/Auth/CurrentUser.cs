using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using Microsoft.AspNetCore.Http;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Domain.Enums;

namespace Supermarket.Infrastructure.Auth;

public sealed class CurrentUser : ICurrentUser
{
    private readonly IHttpContextAccessor _httpContextAccessor;

    public CurrentUser(IHttpContextAccessor httpContextAccessor) => _httpContextAccessor = httpContextAccessor;

    private ClaimsPrincipal Principal =>
        _httpContextAccessor.HttpContext?.User
        ?? throw new UnauthorizedAccessException("No user context available.");

    public Guid UserId
    {
        get
        {
            var value = Principal.FindFirst(JwtRegisteredClaimNames.Sub)?.Value
                        ?? Principal.FindFirst(ClaimTypes.NameIdentifier)?.Value;

            if (string.IsNullOrWhiteSpace(value) || !Guid.TryParse(value, out var id))
                throw new UnauthorizedAccessException("Invalid user id in JWT.");

            return id;
        }
    }

    public UserRole Role
    {
        get
        {
            var value = Principal.FindFirst(ClaimTypes.Role)?.Value;
            if (string.IsNullOrWhiteSpace(value) || !Enum.TryParse<UserRole>(value, true, out var role))
                throw new UnauthorizedAccessException("Invalid role in JWT.");

            return role;
        }
    }
}
