namespace Supermarket.Infrastructure.Auth;

public sealed class JwtOptions
{
    public const string SectionName = "Jwt";

    public string Issuer { get; set; } = "Supermarket.Api";
    public string Audience { get; set; } = "Supermarket.Client";
    public string Secret { get; set; } = "CHANGE_THIS_SECRET_FOR_PRODUCTION_AT_LEAST_32_CHARS";
    public int AccessTokenMinutes { get; set; } = 120;
    public int RefreshTokenDays { get; set; } = 30;
}