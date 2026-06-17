namespace Supermarket.Application.Pos.Models;

public sealed record PosCredentialCreateRequest(
    Guid StoreId,
    string Name,
    bool CanRead = true,
    bool CanWrite = true);
