using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Supermarket.Infrastructure.Auth;
using Supermarket.Infrastructure.Inventory;
using Supermarket.Infrastructure.Persistence;
using Supermarket.Domain.Enums;

const string defaultFile = @"C:\Users\Rupak\Downloads\Stock Items stock code.xls";

var root = Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "..", "..", "..", "..", ".."));
var apiDir = Path.Combine(root, "src", "API");
var config = new ConfigurationBuilder()
    .SetBasePath(apiDir)
    .AddJsonFile("appsettings.json", optional: false)
    .AddJsonFile("appsettings.Development.json", optional: true)
    .AddJsonFile("appsettings.Development.local.json", optional: true)
    .AddEnvironmentVariables()
    .Build();

var connectionString = PostgresConnectionStringNormalizer.Normalize(
    config.GetConnectionString("DefaultConnection") ?? string.Empty);
if (string.IsNullOrWhiteSpace(connectionString) || connectionString.Contains("REPLACE_ME", StringComparison.OrdinalIgnoreCase))
{
    Console.Error.WriteLine("Set ConnectionStrings__DefaultConnection.");
    return 1;
}

var filePath = args.FirstOrDefault(a => !a.StartsWith("--", StringComparison.Ordinal) && File.Exists(a))
    ?? defaultFile;
if (!args.Contains("--samples-missing", StringComparer.OrdinalIgnoreCase) && !File.Exists(filePath))
{
    Console.Error.WriteLine($"File not found: {filePath}");
    return 1;
}

var options = new DbContextOptionsBuilder<ApplicationDbContext>()
    .UseNpgsql(connectionString)
    .Options;

await using var db = new ApplicationDbContext(options);

Guid storeId;
if (args.FirstOrDefault(a => Guid.TryParse(a, out _)) is string storeArg && Guid.TryParse(storeArg, out var parsed))
{
    storeId = parsed;
}
else
{
    storeId = await db.Stores.AsNoTracking()
        .Where(s => s.IsActive && (s.Name.Contains("Ashok") || s.Name.Contains("Bombay")))
        .OrderBy(s => s.Name)
        .Select(s => s.Id)
        .FirstAsync();
}

var storeName = await db.Stores.AsNoTracking().Where(s => s.Id == storeId).Select(s => s.Name).FirstAsync();
var ownerId = await db.Stores.AsNoTracking().Where(s => s.Id == storeId).Select(s => s.OwnerId).FirstAsync();

Console.WriteLine($"Store: {storeName} ({storeId})");
Console.WriteLine($"File:  {filePath}");

if (args.Contains("--merge-first", StringComparer.OrdinalIgnoreCase))
{
    Console.WriteLine("Merging duplicate products by name…");
    var merge = await CatalogDuplicateMerger.MergeByNormalizedNameAsync(db, storeId);
    Console.WriteLine($"  Merged {merge.MergedGroups} groups, deactivated {merge.DeactivatedProducts} products.");
}

if (args.Contains("--backfill-siblings", StringComparer.OrdinalIgnoreCase))
{
    Console.WriteLine("Backfilling stock codes onto barcode catalog rows from name siblings…");
    var updated = await CatalogDuplicateMerger.BackfillStockCodesFromNameSiblingsAsync(db, storeId);
    Console.WriteLine($"  Updated {updated} products.");
    return 0;
}

if (args.Contains("--samples-missing", StringComparer.OrdinalIgnoreCase))
{
    var totalMissing = await db.Products.AsNoTracking()
        .CountAsync(p => p.StoreId == storeId && p.IsActive && p.Barcode != null && p.Barcode != "" && (p.StockCode == null || p.StockCode == ""));
    var missing = await db.Products.AsNoTracking()
        .Where(p => p.StoreId == storeId && p.IsActive && p.Barcode != null && p.Barcode != "" && (p.StockCode == null || p.StockCode == ""))
        .OrderBy(p => p.Name)
        .Take(20)
        .Select(p => new { p.Name, p.Barcode, p.Sku, p.StockCode })
        .ToListAsync();
    var sharma = await db.Products.AsNoTracking()
        .Where(p => p.StoreId == storeId && p.IsActive && p.Name.Contains("YOGHURT SHARMAS 2KG"))
        .Select(p => new { p.Name, p.Barcode, p.Sku, p.StockCode, p.IsActive })
        .ToListAsync();
    Console.WriteLine($"Store: {storeName}");
    Console.WriteLine($"Active with barcode but no stock code: {totalMissing}");
    Console.WriteLine("\nYOGHURT SHARMAS 2KG rows:");
    foreach (var r in sharma)
        Console.WriteLine($"  barcode={r.Barcode} sku={r.Sku} stockCode={r.StockCode ?? "(null)"}");
    Console.WriteLine("\nSample missing:");
    foreach (var r in missing)
        Console.WriteLine($"  {r.Name} | {r.Barcode} | sku={r.Sku}");
    return 0;
}

var scope = new StoreScopeService(db, new FakeCurrentUser(ownerId, UserRole.Owner));
var service = new OwnerProductCatalogService(db, scope);

await using var stream = File.OpenRead(filePath);
var result = await service.ImportStockCodeMappingFileAsync(storeId, stream, Path.GetFileName(filePath));

var withCodes = await db.Products.CountAsync(p => p.StoreId == storeId && p.IsActive && p.StockCode != null && p.StockCode != "");
Console.WriteLine();
Console.WriteLine($"Updated:  {result.Updated}");
Console.WriteLine($"Skipped:  {result.Skipped}");
Console.WriteLine($"NotFound: {result.NotFound}");
Console.WriteLine($"Active products with stock code: {withCodes}");

if (result.Errors.Count > 0)
{
    Console.WriteLine();
    Console.WriteLine("Sample errors:");
    foreach (var error in result.Errors.Take(25))
        Console.WriteLine($"  {error}");
    if (result.Errors.Count > 25)
        Console.WriteLine($"  … and {result.Errors.Count - 25} more");
}

return result.Updated > 0 || result.Skipped > 0 ? 0 : 1;

internal sealed class FakeCurrentUser(Guid userId, UserRole role) : Supermarket.Application.Common.Interfaces.ICurrentUser
{
    public Guid UserId { get; } = userId;
    public UserRole Role { get; } = role;
}
