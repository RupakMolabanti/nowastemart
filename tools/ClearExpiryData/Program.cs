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

Guid? storeFilter = null;
if (args.Contains("--all", StringComparer.OrdinalIgnoreCase))
{
    storeFilter = null;
    Console.WriteLine("Clearing expiry data for all stores…");
}
else if (args.Length > 0 && Guid.TryParse(args[0], out var parsed))
{
    storeFilter = parsed;
    var storeName = await db.Stores.AsNoTracking().Where(s => s.Id == parsed).Select(s => s.Name).FirstOrDefaultAsync();
    Console.WriteLine($"Clearing expiry data for store: {storeName ?? parsed.ToString()}…");
}
else
{
    var store = await db.Stores.AsNoTracking().OrderBy(s => s.Name).FirstOrDefaultAsync();
    if (store is null)
    {
        Console.Error.WriteLine("No stores in database.");
        return 1;
    }

    storeFilter = store.Id;
    Console.WriteLine($"Clearing expiry data for store: {store.Name} ({store.Id})…");
}

var result = await TestExpirySeeder.ClearAsync(db, storeFilter);
Console.WriteLine($"Done. Inventory rows reset: {result.InventoryRowsReset}, order item expiry cleared: {result.OrderItemsCleared}.");
Console.WriteLine("Products now appear under Pending expiry until dates are set via restock or expiry setup.");

return 0;
