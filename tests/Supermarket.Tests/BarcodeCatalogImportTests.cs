using System.Text;
using Supermarket.Domain.Entities;
using Supermarket.Domain.Enums;
using Supermarket.Infrastructure.Auth;
using Supermarket.Infrastructure.Inventory;

namespace Supermarket.Tests;

public sealed class BarcodeCatalogImportTests
{
    private const string IdealposLatestPath = @"C:\Users\Rupak\Downloads\Stock Items Listing_LATEST (2).xls";

    [Fact]
    public void Parse_idealpos_listing_reads_scan_code_from_column_zero()
    {
        if (!File.Exists(IdealposLatestPath))
            return;

        using var stream = File.OpenRead(IdealposLatestPath);
        var rows = BarcodeCatalogImportParser.Parse(stream, Path.GetFileName(IdealposLatestPath));

        Assert.True(rows.Count > 100, $"Expected many rows, got {rows.Count}");
        Assert.Equal("011433115667", rows[0].Barcode);
        Assert.Equal("BANSI MURMURA 907G", rows[0].Name);
        Assert.Equal(8.99m, rows[0].UnitPrice);
    }

    [Fact]
    public void Parse_csv_reads_barcode_name_price_columns()
    {
        const string csv = """
            Barcode,Name,Price
            9300123456789,Test Product,4.50
            1234567890123,Second Item,9.99
            """;

        using var stream = new MemoryStream(Encoding.UTF8.GetBytes(csv));
        var rows = BarcodeCatalogImportParser.Parse(stream, "catalog.csv");

        Assert.Equal(2, rows.Count);
        Assert.Equal("9300123456789", rows[0].Barcode);
        Assert.Equal("Test Product", rows[0].Name);
        Assert.Equal(4.50m, rows[0].UnitPrice);
    }

    [Fact]
    public async Task ImportBarcodeCatalog_creates_and_updates_by_barcode_only()
    {
        await using var db = TestDbFactory.Create();

        var owner = new User { Email = "import@test.com", PasswordHash = "x", FullName = "O", Role = UserRole.Owner, IsActive = true };
        var store = new Store { OwnerId = owner.Id, Name = "S", IsActive = true };
        var existing = new Product
        {
            StoreId = store.Id,
            Barcode = "9300123456789",
            Name = "Old Name",
            Category = "Grocery",
            UnitPrice = 1m,
            IsActive = true
        };

        db.Users.Add(owner);
        db.Stores.Add(store);
        db.Products.Add(existing);
        await db.SaveChangesAsync();

        const string csv = """
            Barcode,Name,Price
            9300123456789,Updated Name,5.50
            1234567890123,Brand New,2.25
            """;

        using var stream = new MemoryStream(Encoding.UTF8.GetBytes(csv));
        var service = new OwnerProductCatalogService(
            db,
            new StoreScopeService(db, new FakeCurrentUser(owner.Id, UserRole.Owner)));

        var result = await service.ImportBarcodeCatalogAsync(store.Id, stream, "catalog.csv");

        Assert.Equal(2, result.ParsedRows);
        Assert.Equal(1, result.Created);
        Assert.Equal(1, result.Updated);

        var products = db.Products.Where(p => p.StoreId == store.Id).OrderBy(p => p.Name).ToList();
        Assert.Equal(2, products.Count);
        Assert.Equal("Brand New", products[0].Name);
        Assert.Equal(2.25m, products[0].UnitPrice);
        Assert.Equal("Updated Name", products[1].Name);
        Assert.Equal(1m, products[1].UnitPrice);
        Assert.DoesNotContain(products, p => p.InventoryItems.Any());
    }
}
