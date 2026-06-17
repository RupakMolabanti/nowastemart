using Microsoft.EntityFrameworkCore;
using Supermarket.Application.Inventory.Models;
using Supermarket.Domain.Entities;
using Supermarket.Domain.Enums;
using Supermarket.Infrastructure.Auth;
using Supermarket.Infrastructure.Barcode;
using Supermarket.Infrastructure.Inventory;

namespace Supermarket.Tests;

public sealed class FindProductByNameTests
{
    [Fact]
    public async Task FindProductByName_returns_sku_for_exact_catalog_match()
    {
        await using var db = TestDbFactory.Create();

        var owner = new User { Email = "name@test.com", PasswordHash = "x", FullName = "O", Role = UserRole.Owner, IsActive = true };
        var store = new Store { OwnerId = owner.Id, Name = "S", IsActive = true };
        var product = new Product
        {
            StoreId = store.Id,
            Sku = "DEEP-400G",
            Name = "DEEP CUMIN SEEDS 400G",
            Category = "Spices",
            UnitPrice = 9.5m,
            IsActive = true
        };

        db.Users.Add(owner);
        db.Stores.Add(store);
        db.Products.Add(product);
        await db.SaveChangesAsync();

        var catalog = new OwnerProductCatalogService(
            db,
            new StoreScopeService(db, new FakeCurrentUser(owner.Id, UserRole.Owner)));

        var found = await catalog.FindProductByNameAsync(store.Id, "deep cumin seeds 400g");

        Assert.NotNull(found);
        Assert.Equal("DEEP-400G", found.Sku);
        Assert.Equal("DEEP CUMIN SEEDS 400G", found.Name);
    }

    [Fact]
    public async Task Resolve_uses_catalog_by_name_when_external_only_has_name()
    {
        await using var db = TestDbFactory.Create();

        var owner = new User { Email = "scan-name@test.com", PasswordHash = "x", FullName = "O", Role = UserRole.Owner, IsActive = true };
        var store = new Store { OwnerId = owner.Id, Name = "S", IsActive = true };
        var product = new Product
        {
            StoreId = store.Id,
            Sku = "PARLE-01",
            Name = "AB Parle G",
            Category = "Biscuits",
            UnitPrice = 2.5m,
            IsActive = true
        };

        db.Users.Add(owner);
        db.Stores.Add(store);
        db.Products.Add(product);
        await db.SaveChangesAsync();

        var catalog = new OwnerProductCatalogService(
            db,
            new StoreScopeService(db, new FakeCurrentUser(owner.Id, UserRole.Owner)));

        var external = new FakeExternalBarcodeProvider("AB Parle G");
        var service = new BarcodeScanService(catalog, [external]);

        var result = await service.ResolveAsync(store.Id, "8901234567890");

        Assert.Equal("catalog_by_name", result.Source);
        Assert.NotNull(result.Product);
        Assert.Equal("PARLE-01", result.Product.Sku);
        Assert.Equal("AB Parle G", result.Product.Name);
    }

    [Fact]
    public async Task ImportBarcodeCatalog_links_by_name_when_barcode_missing()
    {
        await using var db = TestDbFactory.Create();

        var owner = new User { Email = "import-name@test.com", PasswordHash = "x", FullName = "O", Role = UserRole.Owner, IsActive = true };
        var store = new Store { OwnerId = owner.Id, Name = "S", IsActive = true };
        var product = new Product
        {
            StoreId = store.Id,
            Sku = "SKU-99",
            Name = "Matched By Name",
            Category = "General",
            UnitPrice = 1m,
            IsActive = true
        };

        db.Users.Add(owner);
        db.Stores.Add(store);
        db.Products.Add(product);
        await db.SaveChangesAsync();

        const string csv = """
            Barcode,Name,Price
            9300123456789,Matched By Name,4.50
            """;

        using var stream = new MemoryStream(System.Text.Encoding.UTF8.GetBytes(csv));
        var service = new OwnerProductCatalogService(
            db,
            new StoreScopeService(db, new FakeCurrentUser(owner.Id, UserRole.Owner)));

        var result = await service.ImportBarcodeCatalogAsync(store.Id, stream, "catalog.csv");

        Assert.Equal(1, result.Updated);
        Assert.Equal(0, result.Created);

        var updated = await db.Products.SingleAsync(p => p.StoreId == store.Id);
        Assert.Equal("9300123456789", updated.Barcode);
        Assert.Equal("SKU-99", updated.Sku);
        Assert.Equal(4.50m, updated.UnitPrice);
    }

    private sealed class FakeExternalBarcodeProvider(string productName)
        : Application.Inventory.Interfaces.IExternalBarcodeProvider
    {
        public string ProviderName => "fake";

        public Task<ExternalBarcodeMetadata?> LookupAsync(string barcode, CancellationToken cancellationToken = default)
            => Task.FromResult<ExternalBarcodeMetadata?>(
                new ExternalBarcodeMetadata(barcode, productName, null, "Snacks", null, "Fake DB"));
    }
}
