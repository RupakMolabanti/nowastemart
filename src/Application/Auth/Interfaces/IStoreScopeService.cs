using Supermarket.Domain.Enums;

namespace Supermarket.Application.Auth.Interfaces;

public interface IStoreScopeService
{
    bool CanAccessAllStores { get; }
    Task<IReadOnlyList<Guid>> GetAccessibleStoreIdsAsync(CancellationToken cancellationToken = default);
    Task EnsureCanAccessStoreAsync(Guid storeId, CancellationToken cancellationToken = default);
}
