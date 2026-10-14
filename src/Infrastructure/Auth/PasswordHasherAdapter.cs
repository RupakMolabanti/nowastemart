using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Options;
using Supermarket.Application.Common.Interfaces;

namespace Supermarket.Infrastructure.Auth;

public sealed class PasswordHasherAdapter : IPasswordHasher
{
    // 10,000 is enough on the small API server. The count is stored in each hash, so existing passwords still verify.
    private readonly PasswordHasher<object> _hasher = new(Options.Create(new PasswordHasherOptions
    {
        IterationCount = 10_000
    }));
    private static readonly object DummyUser = new();

    public string HashPassword(string password) => _hasher.HashPassword(DummyUser, password);

    public bool VerifyPassword(string hash, string password) =>
        _hasher.VerifyHashedPassword(DummyUser, hash, password) is PasswordVerificationResult.Success or PasswordVerificationResult.SuccessRehashNeeded;
}