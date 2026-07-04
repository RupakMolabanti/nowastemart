using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Supermarket.Infrastructure.Inventory;
using Supermarket.Infrastructure.Persistence;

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
    Console.Error.WriteLine("Set ConnectionStrings__DefaultConnection or update src/API/appsettings.Development.local.json.");
    return 1;
}

var options = new DbContextOptionsBuilder<ApplicationDbContext>()
    .UseNpgsql(connectionString)
    .Options;

await using var db = new ApplicationDbContext(options);

if (args.Contains("--list-stores", StringComparer.OrdinalIgnoreCase))
{
    var stores = await db.Stores.AsNoTracking().OrderBy(s => s.Name).ToListAsync();
    foreach (var store in stores)
        Console.WriteLine($"{store.Name} | active={store.IsActive} | {store.Id}");
    return 0;
}

IReadOnlyList<Guid> storeIds;
if (args.Contains("--all", StringComparer.OrdinalIgnoreCase))
{
    storeIds = await db.Stores.AsNoTracking()
        .Where(s => s.IsActive)
        .OrderBy(s => s.Name)
        .Select(s => s.Id)
        .ToListAsync();
    Console.WriteLine($"Merging duplicate products for all {storeIds.Count} active stores…");
}
else if (args.Length > 0 && Guid.TryParse(args[0], out var parsed))
{
    var storeName = await db.Stores.AsNoTracking().Where(s => s.Id == parsed).Select(s => s.Name).FirstOrDefaultAsync();
    storeIds = [parsed];
    Console.WriteLine($"Merging duplicate products for store: {storeName ?? parsed.ToString()}…");
}
else
{
    var store = await db.Stores.AsNoTracking().OrderBy(s => s.Name).FirstOrDefaultAsync();
    if (store is null)
    {
        Console.Error.WriteLine("No stores in database.");
        return 1;
    }

    storeIds = [store.Id];
    Console.WriteLine($"Merging duplicate products for store: {store.Name} ({store.Id})…");
}

var totalGroups = 0;
var totalDeactivated = 0;
foreach (var storeId in storeIds)
{
    var storeName = await db.Stores.AsNoTracking().Where(s => s.Id == storeId).Select(s => s.Name).FirstOrDefaultAsync();
    Console.WriteLine($"Processing {storeName}…");
    var activeCount = await db.Products.CountAsync(p => p.StoreId == storeId && p.IsActive);
    Console.WriteLine($"  Active products: {activeCount}");
    var result = await CatalogDuplicateMerger.MergeByNormalizedNameAsync(db, storeId);
    totalGroups += result.MergedGroups;
    totalDeactivated += result.DeactivatedProducts;
    Console.WriteLine(
        $"{storeName}: merged {result.MergedGroups} duplicate groups, deactivated {result.DeactivatedProducts} products.");
}

Console.WriteLine($"Done. Total groups merged: {totalGroups}, products deactivated: {totalDeactivated}.");
return 0;
