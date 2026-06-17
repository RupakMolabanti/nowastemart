using Supermarket.Application.Common.Models;

namespace Supermarket.Application.Common.Interfaces;

public interface IStoreProvisioningService
{
    Task<StoreSelectionDto> CreateForCurrentOwnerAsync(CreateStoreRequest request, CancellationToken cancellationToken = default);
}
