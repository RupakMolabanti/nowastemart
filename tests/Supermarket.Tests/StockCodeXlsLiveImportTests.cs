using Microsoft.EntityFrameworkCore;
using Supermarket.Domain.Enums;
using Supermarket.Infrastructure.Auth;
using Supermarket.Infrastructure.Inventory;
using Supermarket.Infrastructure.Persistence;

namespace Supermarket.Tests;

/// <summary>Run with RUN_STOCK_IMPORT=1 and ConnectionStrings__DefaultConnection set.</summary>
public sealed class StockCodeXlsLiveImportTests
{
    private const string SamplePath = @"C:\Users\Rupak\Downloads\Stock Items stock code.xls";

    [Fact]
    public async Task Import_ashok_bombay_stock_codes_from_xls()
    {
        if (Environment.GetEnvironmentVariable("RUN_STOCK_IMPORT") != "1")
            return;

        if (!File.Exists(SamplePath))
            throw new FileNotFoundException(SamplePath);

        var connection = Environment.GetEnvironmentVariable("ConnectionStrings__DefaultConnection");
        if (string.IsNullOrWhiteSpace(connection))
            throw new InvalidOperationException("ConnectionStrings__DefaultConnection is not configured.");

        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseNpgsql(connection)
            .Options;

        await using var db = new ApplicationDbContext(options);
        await db.Database.MigrateAsync();

        var store = await db.Stores.AsNoTracking()
            .Where(s => s.IsActive && (s.Name.Contains("Ashok") || s.Name.Contains("Bombay")))
            .OrderBy(s => s.Name)
            .FirstOrDefaultAsync();

        if (store is null)
            throw new InvalidOperationException("Ashok/Bombay store not found.");

        var scope = new StoreScopeService(db, new FakeCurrentUser(store.OwnerId, UserRole.Owner));
        var service = new OwnerProductCatalogService(db, scope);

        await using var stream = File.OpenRead(SamplePath);
        var result = await service.ImportStockCodeMappingFileAsync(store.Id, stream, Path.GetFileName(SamplePath));

        var withCodes = await db.Products.CountAsync(p => p.StoreId == store.Id && p.StockCode != null && p.StockCode != "");
        Console.WriteLine($"Store: {store.Name} ({store.Id})");
        Console.WriteLine($"Updated={result.Updated} NotFound={result.NotFound} Skipped={result.Skipped} ProductsWithStockCode={withCodes}");
        if (result.Errors.Count > 0)
            Console.WriteLine(string.Join(Environment.NewLine, result.Errors.Take(20)));

        Assert.True(result.Updated > 0, $"No products updated. NotFound={result.NotFound}");
    }
}
