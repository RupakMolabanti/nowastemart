namespace Supermarket.Application.Pos.Models;

public sealed record PosCredentialValidationResult(
    Guid CredentialId,
    Guid StoreId,
    bool CanRead,
    bool CanWrite,
    bool IsActive);
