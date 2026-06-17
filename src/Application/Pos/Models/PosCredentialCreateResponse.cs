namespace Supermarket.Application.Pos.Models;

public sealed record PosCredentialCreateResponse(
    Guid CredentialId,
    Guid StoreId,
    string Name,
    string ApiKey,
    string ApiSecret,
    bool CanRead,
    bool CanWrite);
