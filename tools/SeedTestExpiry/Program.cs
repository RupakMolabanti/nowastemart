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

var connectionString = config.GetConnectionString("DefaultConnection");
if (string.IsNullOrWhiteSpace(connectionString) || connectionString.Contains("REPLACE_ME", StringComparison.OrdinalIgnoreCase))
{
    Console.Error.WriteLine("Set ConnectionStrings__DefaultConnection or update src/API/appsettings.json with your Neon connection string.");
    return 1;
}

var options = new DbContextOptionsBuilder<ApplicationDbContext>()
    .UseNpgsql(connectionString)
    .Options;

await using var db = new ApplicationDbContext(options);

Guid[] storeIds;
if (args.Contains("--all", StringComparer.OrdinalIgnoreCase))
{
    storeIds = await db.Stores.AsNoTracking().OrderBy(s => s.Name).Select(s => s.Id).ToArrayAsync();
    if (storeIds.Length == 0)
    {
        Console.Error.WriteLine("No stores in database.");
        return 1;
    }
}
else if (args.Length > 0 && Guid.TryParse(args[0], out var parsed))
{
    storeIds = [parsed];
}
else
{
    var store = await db.Stores.AsNoTracking().OrderBy(s => s.Name).FirstOrDefaultAsync();
    if (store is null)
    {
        Console.Error.WriteLine("No stores in database.");
        return 1;
    }

    Console.WriteLine($"Using store: {store.Name} ({store.Id})");
    storeIds = [store.Id];
}

foreach (var storeId in storeIds)
{
    var storeName = await db.Stores.AsNoTracking().Where(s => s.Id == storeId).Select(s => s.Name).FirstAsync();
    Console.WriteLine($"Store: {storeName} ({storeId})");
    var result = await TestExpirySeeder.SeedAsync(db, storeId);
    Console.WriteLine($"  Processed {result.ProductsProcessed} products ({result.InventoryCreated} created, {result.InventoryUpdated} updated).");
    foreach (var (bucket, count) in result.ExpiryDistribution.OrderBy(x => x.Key))
        Console.WriteLine($"    {bucket}: {count}");
}

return 0;
