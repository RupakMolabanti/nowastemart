using Supermarket.Application.Inventory.Models;

namespace Supermarket.Application.Inventory.Interfaces;

public interface IExternalBarcodeProvider
{
    string ProviderName { get; }

    Task<ExternalBarcodeMetadata?> LookupAsync(string barcode, CancellationToken cancellationToken = default);
}
