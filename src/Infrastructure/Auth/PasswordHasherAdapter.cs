using Microsoft.AspNetCore.Identity;
using Supermarket.Application.Common.Interfaces;

namespace Supermarket.Infrastructure.Auth;

public sealed class PasswordHasherAdapter : IPasswordHasher
{
    private readonly PasswordHasher<object> _hasher = new();
    private static readonly object DummyUser = new();

    public string HashPassword(string password) => _hasher.HashPassword(DummyUser, password);

    public bool VerifyPassword(string hash, string password) =>
        _hasher.VerifyHashedPassword(DummyUser, hash, password) is PasswordVerificationResult.Success or PasswordVerificationResult.SuccessRehashNeeded;
}