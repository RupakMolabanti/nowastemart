namespace Supermarket.Application.Common.Interfaces;

public interface INutritionLookupService
{
    Task<string?> GetSummaryByBarcodeAsync(string barcode, CancellationToken cancellationToken = default);
}
