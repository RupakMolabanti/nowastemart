namespace Supermarket.Application.Pos.Models;

public sealed record PosCredentialInfo(
    Guid CredentialId,
    Guid StoreId,
    string Name,
    bool CanRead,
    bool CanWrite,
    bool IsActive,
    DateTime? LastUsedAtUtc);
