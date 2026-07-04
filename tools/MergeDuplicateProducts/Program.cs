using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Supermarket.Application.Common;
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

if (args.Contains("--analyze", StringComparer.OrdinalIgnoreCase))
{
    var storeId = args.FirstOrDefault(a => Guid.TryParse(a, out _)) is string idStr && Guid.TryParse(idStr, out var parsed)
        ? parsed
        : await db.Stores.AsNoTracking().Where(s => s.IsActive && s.Name.Contains("Ashok")).Select(s => s.Id).FirstAsync();

    var storeName = await db.Stores.AsNoTracking().Where(s => s.Id == storeId).Select(s => s.Name).FirstAsync();
    Console.WriteLine($"Store: {storeName} ({storeId})\n");

    var active = await db.Products.AsNoTracking().CountAsync(p => p.StoreId == storeId && p.IsActive);
    var inactive = await db.Products.AsNoTracking().CountAsync(p => p.StoreId == storeId && !p.IsActive);
    Console.WriteLine($"Active products:   {active}");
    Console.WriteLine($"Inactive products: {inactive}\n");

    var products = await db.Products.AsNoTracking()
        .Where(p => p.StoreId == storeId && p.IsActive)
        .Select(p => new { p.Name, p.Barcode, p.Sku, p.StockCode })
        .ToListAsync();

    var uniqueNames = products.Select(p => ProductNameNormalizer.Normalize(p.Name)).Where(n => n.Length > 0).Distinct().Count();
    var duplicateNameGroups = products
        .GroupBy(p => ProductNameNormalizer.Normalize(p.Name))
        .Where(g => g.Key.Length > 0 && g.Count() > 1)
        .ToList();
    var extraFromDupes = duplicateNameGroups.Sum(g => g.Count() - 1);

    Console.WriteLine($"Unique product names:      {uniqueNames}");
    Console.WriteLine($"Duplicate name groups:     {duplicateNameGroups.Count}");
    Console.WriteLine($"Extra rows from dupes:     {extraFromDupes}");
    Console.WriteLine($"Estimated after full merge: ~{active - extraFromDupes}\n");

    var barcodeOnly = products.Count(p => !string.IsNullOrWhiteSpace(p.Barcode) && string.IsNullOrWhiteSpace(p.Sku));
    var skuOnly = products.Count(p => string.IsNullOrWhiteSpace(p.Barcode) && !string.IsNullOrWhiteSpace(p.Sku));
    var both = products.Count(p => !string.IsNullOrWhiteSpace(p.Barcode) && !string.IsNullOrWhiteSpace(p.Sku));
    var neither = products.Count(p => string.IsNullOrWhiteSpace(p.Barcode) && string.IsNullOrWhiteSpace(p.Sku));
    Console.WriteLine("Identifier breakdown:");
    Console.WriteLine($"  Barcode only: {barcodeOnly}");
    Console.WriteLine($"  SKU only:     {skuOnly}");
    Console.WriteLine($"  Both:         {both}");
    Console.WriteLine($"  Neither:      {neither}\n");

    Console.WriteLine("Sample duplicate groups:");
    foreach (var group in duplicateNameGroups.OrderByDescending(g => g.Count()).Take(8))
    {
        var codes = string.Join(" | ", group.Select(p =>
            !string.IsNullOrWhiteSpace(p.Barcode) ? p.Barcode
            : !string.IsNullOrWhiteSpace(p.Sku) ? p.Sku
            : !string.IsNullOrWhiteSpace(p.StockCode) ? p.StockCode
            : "no code"));
        Console.WriteLine($"  x{group.Count()} {group.First().Name} [{codes}]");
    }

    var productIds = await db.Products.AsNoTracking()
        .Where(p => p.StoreId == storeId && p.IsActive)
        .Select(p => p.Id)
        .ToListAsync();

    var withStock = await db.Inventory.AsNoTracking()
        .Where(i => productIds.Contains(i.ProductId) && i.Quantity != 0)
        .Select(i => i.ProductId)
        .Distinct()
        .CountAsync();

    var zeroStockProducts = active - withStock;
    Console.WriteLine($"\nProducts with non-zero stock: {withStock}");
    Console.WriteLine($"Products with zero/no stock:  {zeroStockProducts}");

    var wcSyncProducts = await db.Inventory.AsNoTracking()
        .Where(i => productIds.Contains(i.ProductId) && i.LotNumber == "WC-SYNC")
        .Select(i => i.ProductId)
        .Distinct()
        .CountAsync();
    Console.WriteLine($"Products with WC-SYNC inventory lot: {wcSyncProducts}");

    var distinctBarcodes = products.Count(p => !string.IsNullOrWhiteSpace(p.Barcode));
    var distinctSkus = products.Select(p => p.Sku?.Trim()).Where(s => !string.IsNullOrWhiteSpace(s)).Distinct(StringComparer.OrdinalIgnoreCase).Count();
    Console.WriteLine($"Rows with barcode: {distinctBarcodes}");
    Console.WriteLine($"Distinct SKUs:     {distinctSkus}");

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
