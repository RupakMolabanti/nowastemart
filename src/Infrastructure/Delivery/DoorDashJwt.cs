using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using Microsoft.IdentityModel.Tokens;

namespace Supermarket.Infrastructure.Delivery;

public static class DoorDashJwt
{
    public static string Create(string developerId, string keyId, string signingSecret, DateTime utcNow)
    {
        var decodedSecret = Base64UrlEncoder.DecodeBytes(signingSecret);
        var securityKey = new SymmetricSecurityKey(decodedSecret);
        var credentials = new SigningCredentials(securityKey, SecurityAlgorithms.HmacSha256);
        var header = new JwtHeader(credentials);
        header["dd-ver"] = "DD-JWT-V1";
        header["typ"] = "JWT";
        header["kid"] = keyId;

        var payload = new JwtPayload(
            issuer: developerId,
            audience: "doordash",
            claims: [new Claim("kid", keyId)],
            notBefore: null,
            expires: utcNow.AddSeconds(300),
            issuedAt: utcNow);

        return new JwtSecurityTokenHandler().WriteToken(new JwtSecurityToken(header, payload));
    }
}
