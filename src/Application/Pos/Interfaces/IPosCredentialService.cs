using Supermarket.Application.Pos.Models;

namespace Supermarket.Application.Pos.Interfaces;

public interface IPosCredentialService
{
    Task<PosCredentialCreateResponse> CreateAsync(PosCredentialCreateRequest request, CancellationToken cancellationToken = default);
    Task<IReadOnlyList<PosCredentialInfo>> ListByStoreAsync(Guid storeId, CancellationToken cancellationToken = default);
    Task RevokeAsync(Guid credentialId, CancellationToken cancellationToken = default);

    Task<PosCredentialValidationResult?> ValidateAsync(string apiKey, string apiSecret, CancellationToken cancellationToken = default);
    Task MarkUsedAsync(Guid credentialId, CancellationToken cancellationToken = default);
}
