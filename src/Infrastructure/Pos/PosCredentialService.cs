using System.Security.Cryptography;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Application.Pos.Interfaces;
using Supermarket.Application.Pos.Models;
using Supermarket.Domain.Entities;

namespace Supermarket.Infrastructure.Pos;

public sealed class PosCredentialService : IPosCredentialService
{
    private readonly IApplicationDbContext _db;

    public PosCredentialService(IApplicationDbContext db) => _db = db;

    public async Task<PosCredentialCreateResponse> CreateAsync(PosCredentialCreateRequest request, CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(request.Name))
            throw new InvalidOperationException("Credential name is required.");

        if (!request.CanRead && !request.CanWrite)
            throw new InvalidOperationException("At least one permission is required.");

        var storeExists = await _db.Stores.AsNoTracking().AnyAsync(s => s.Id == request.StoreId, cancellationToken);
        if (!storeExists)
            throw new InvalidOperationException("Store not found.");

        var apiKey = "pos_" + ToUrlSafe(RandomNumberGenerator.GetBytes(18));
        var apiSecret = ToUrlSafe(RandomNumberGenerator.GetBytes(32));

        var credential = new PosApiCredential
        {
            StoreId = request.StoreId,
            Name = request.Name.Trim(),
            ApiKeyHash = Sha256(apiKey),
            ApiSecretHash = Sha256(apiSecret),
            CanRead = request.CanRead,
            CanWrite = request.CanWrite,
            IsActive = true
        };

        _db.PosApiCredentials.Add(credential);
        await _db.SaveChangesAsync(cancellationToken);

        return new PosCredentialCreateResponse(
            credential.Id,
            credential.StoreId,
            credential.Name,
            apiKey,
            apiSecret,
            credential.CanRead,
            credential.CanWrite);
    }

    public async Task<IReadOnlyList<PosCredentialInfo>> ListByStoreAsync(Guid storeId, CancellationToken cancellationToken = default)
    {
        return await _db.PosApiCredentials
            .AsNoTracking()
            .Where(c => c.StoreId == storeId)
            .OrderByDescending(c => c.CreatedAtUtc)
            .Select(c => new PosCredentialInfo(c.Id, c.StoreId, c.Name, c.CanRead, c.CanWrite, c.IsActive, c.LastUsedAtUtc))
            .ToListAsync(cancellationToken);
    }

    public async Task RevokeAsync(Guid credentialId, CancellationToken cancellationToken = default)
    {
        var credential = await _db.PosApiCredentials.FirstOrDefaultAsync(c => c.Id == credentialId, cancellationToken)
            ?? throw new InvalidOperationException("Credential not found.");

        credential.IsActive = false;
        await _db.SaveChangesAsync(cancellationToken);
    }

    public async Task<PosCredentialValidationResult?> ValidateAsync(string apiKey, string apiSecret, CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(apiKey) || string.IsNullOrWhiteSpace(apiSecret))
            return null;

        var keyHash = Sha256(apiKey);
        var secretHash = Sha256(apiSecret);

        var credential = await _db.PosApiCredentials
            .AsNoTracking()
            .FirstOrDefaultAsync(c => c.ApiKeyHash == keyHash && c.ApiSecretHash == secretHash && c.IsActive, cancellationToken);

        return credential is null
            ? null
            : new PosCredentialValidationResult(credential.Id, credential.StoreId, credential.CanRead, credential.CanWrite, credential.IsActive);
    }

    public async Task MarkUsedAsync(Guid credentialId, CancellationToken cancellationToken = default)
    {
        var credential = await _db.PosApiCredentials.FirstOrDefaultAsync(c => c.Id == credentialId, cancellationToken);
        if (credential is null) return;

        credential.LastUsedAtUtc = DateTime.UtcNow;
        await _db.SaveChangesAsync(cancellationToken);
    }

    private static string Sha256(string input)
    {
        var hash = SHA256.HashData(Encoding.UTF8.GetBytes(input));
        return Convert.ToHexString(hash);
    }

    private static string ToUrlSafe(byte[] bytes)
    {
        return Convert.ToBase64String(bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_');
    }
}
