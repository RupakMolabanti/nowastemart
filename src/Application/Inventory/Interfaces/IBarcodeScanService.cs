using Supermarket.Application.Inventory.Models;

namespace Supermarket.Application.Inventory.Interfaces;

public interface IBarcodeScanService
{
    Task<BarcodeScanResult> ResolveAsync(Guid storeId, string code, CancellationToken cancellationToken = default);
}
