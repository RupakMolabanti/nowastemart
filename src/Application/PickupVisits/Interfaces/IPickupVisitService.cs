using Supermarket.Application.Customer.Models;

namespace Supermarket.Application.PickupVisits.Interfaces;

public interface IPickupVisitService
{
    Task<IReadOnlyList<PickupVisitDto>> ListForStoreAsync(Guid storeId, CancellationToken cancellationToken = default);
}
