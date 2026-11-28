using FluentValidation;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using Supermarket.Application.Auth.Models;
using Supermarket.Application.Auth.Validation;
using Supermarket.Domain.Entities;
using Supermarket.Domain.Enums;
using Supermarket.Infrastructure.Auth;
using Supermarket.Infrastructure.Persistence;

namespace Supermarket.Tests;

public sealed class RegistrationInviteTests
{
    [Fact]
    public async Task Request_Invite_Sends_Email_And_Complete_Creates_User()
    {
        await using var db = TestDbFactory.Create();
        var email = new FakeEmailSender();
        var auth = CreateAuthService(db, email);

        await auth.RequestRegistrationInviteAsync(
            new RequestRegistrationInviteRequest("new-owner@test.com", "Owner"));

        Assert.Single(email.Sent);
        Assert.Equal("new-owner@test.com", email.Sent[0].To);
        Assert.Contains("register/complete", email.Sent[0].Body);

        var token = ExtractTokenFromBody(email.Sent[0].Body);
        var preview = await auth.GetRegistrationInvitePreviewAsync(token);
        Assert.NotNull(preview);
        Assert.Equal("new-owner@test.com", preview!.Email);

        var response = await auth.CompleteRegistrationAsync(
            new CompleteRegistrationRequest(token, "Password1", "New Owner", null));

        Assert.Equal("new-owner@test.com", response.Email);
        Assert.True(await db.Users.AnyAsync(u => u.Email == "new-owner@test.com"));
    }

    [Fact]
    public async Task Request_Invite_Does_Not_Send_When_Email_Already_Registered()
    {
        await using var db = TestDbFactory.Create();
        db.Users.Add(new User
        {
            Email = "taken@test.com",
            PasswordHash = "x",
            FullName = "Taken",
            Role = UserRole.Owner,
            IsActive = true
        });
        await db.SaveChangesAsync();

        var email = new FakeEmailSender();
        var auth = CreateAuthService(db, email);

        await auth.RequestRegistrationInviteAsync(
            new RequestRegistrationInviteRequest("taken@test.com", "Owner"));

        Assert.Empty(email.Sent);
    }

    [Fact]
    public async Task Complete_Registration_Rejects_Reused_Token()
    {
        await using var db = TestDbFactory.Create();
        var email = new FakeEmailSender();
        var auth = CreateAuthService(db, email);

        await auth.RequestRegistrationInviteAsync(
            new RequestRegistrationInviteRequest("reuse@test.com", "Customer"));

        var token = ExtractTokenFromBody(email.Sent[0].Body);

        await auth.CompleteRegistrationAsync(
            new CompleteRegistrationRequest(token, "Password1", "First User", null));

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            auth.CompleteRegistrationAsync(
                new CompleteRegistrationRequest(token, "Password1", "Second User", null)));
    }

    private static AuthService CreateAuthService(TestApplicationDbContext db, FakeEmailSender email)
    {
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Jwt:Secret"] = "SUPERMARKET_TEST_SECRET_KEY_32_CHARS_MIN",
                ["Jwt:Issuer"] = "test",
                ["Jwt:Audience"] = "test",
                ["Auth:RegistrationBaseUrl"] = "http://localhost:3000/register/complete",
                ["Auth:PasswordResetBaseUrl"] = "http://localhost:3000/reset-password"
            })
            .Build();

        return new AuthService(
            db,
            new JwtTokenGenerator(Options.Create(new JwtOptions
            {
                Secret = "SUPERMARKET_TEST_SECRET_KEY_32_CHARS_MIN",
                Issuer = "test",
                Audience = "test"
            })),
            new PasswordHasherAdapter(),
            email,
            config,
            new OidcJwksCache(
                new Microsoft.Extensions.DependencyInjection.ServiceCollection()
                    .AddHttpClient().BuildServiceProvider()
                    .GetRequiredService<IHttpClientFactory>(),
                new Microsoft.Extensions.Caching.Memory.MemoryCache(
                    new Microsoft.Extensions.Caching.Memory.MemoryCacheOptions())),
            Microsoft.Extensions.Logging.Abstractions.NullLogger<AuthService>.Instance,
            new RequestRegistrationInviteRequestValidator(),
            new CompleteRegistrationRequestValidator(),
            new RegisterRequestValidator(),
            new LoginRequestValidator(),
            new RefreshRequestValidator(),
            new UpdateCurrentUserRequestValidator());
    }

    private static string ExtractTokenFromBody(string body)
    {
        const string marker = "token=";
        var idx = body.IndexOf(marker, StringComparison.Ordinal);
        Assert.True(idx >= 0);
        var start = idx + marker.Length;
        var end = body.IndexOfAny(['\n', '\r', ' ', '&'], start);
        var encoded = end < 0 ? body[start..] : body[start..end];
        return Uri.UnescapeDataString(encoded);
    }
}
