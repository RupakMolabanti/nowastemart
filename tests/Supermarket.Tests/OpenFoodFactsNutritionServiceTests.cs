using Supermarket.Infrastructure.Integrations;

namespace Supermarket.Tests;

public sealed class OpenFoodFactsNutritionServiceTests
{
    [Fact]
    public async Task Returns_null_for_short_barcode()
    {
        var service = new OpenFoodFactsNutritionService(new HttpClient(), Microsoft.Extensions.Logging.Abstractions.NullLogger<OpenFoodFactsNutritionService>.Instance);
        var result = await service.GetSummaryByBarcodeAsync("123");
        Assert.Null(result);
    }
}
