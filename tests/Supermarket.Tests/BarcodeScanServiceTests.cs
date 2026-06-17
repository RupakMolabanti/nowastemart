using Supermarket.Application.Inventory.Models;
using Supermarket.Domain.Entities;
using Supermarket.Domain.Enums;
using Supermarket.Infrastructure.Auth;
using Supermarket.Infrastructure.Barcode;
using Supermarket.Infrastructure.Inventory;

namespace Supermarket.Tests;

public sealed class BarcodeScanServiceTests
{
    [Fact]
    public async Task Resolve_prefers_catalog_over_external()
    {
        await using var db = TestDbFactory.Create();

        var owner = new User { Email = "scan@test.com", PasswordHash = "x", FullName = "O", Role = UserRole.Owner, IsActive = true };
        var store = new Store { OwnerId = owner.Id, Name = "S", IsActive = true };
        var product = new Product
        {
            StoreId = store.Id,
            Barcode = "3017620422003",
            Name = "Local Nutella",
            Category = "Spreads",
            UnitPrice = 6m,
            IsActive = true
        };

        db.Users.Add(owner);
        db.Stores.Add(store);
        db.Products.Add(product);
        await db.SaveChangesAsync();

        var catalog = new OwnerProductCatalogService(
            db,
            new StoreScopeService(db, new FakeCurrentUser(owner.Id, UserRole.Owner)));

        var external = new FakeExternalBarcodeProvider();
        var service = new BarcodeScanService(catalog, [external]);

        var result = await service.ResolveAsync(store.Id, "3017620422003");

        Assert.Equal("catalog", result.Source);
        Assert.Equal("Local Nutella", result.Product?.Name);
        Assert.Null(result.External);
        Assert.False(external.WasCalled);
    }

    [Fact]
    public async Task Resolve_uses_external_when_not_in_catalog()
    {
        await using var db = TestDbFactory.Create();

        var owner = new User { Email = "scan2@test.com", PasswordHash = "x", FullName = "O", Role = UserRole.Owner, IsActive = true };
        var store = new Store { OwnerId = owner.Id, Name = "S", IsActive = true };

        db.Users.Add(owner);
        db.Stores.Add(store);
        await db.SaveChangesAsync();

        var catalog = new OwnerProductCatalogService(
            db,
            new StoreScopeService(db, new FakeCurrentUser(owner.Id, UserRole.Owner)));

        var external = new FakeExternalBarcodeProvider();
        var service = new BarcodeScanService(catalog, [external]);

        var result = await service.ResolveAsync(store.Id, "3017620422003");

        Assert.Equal("external", result.Source);
        Assert.NotNull(result.External);
        Assert.Equal("Public Product", result.External.Name);
        Assert.Null(result.Product);
    }

    private sealed class FakeExternalBarcodeProvider : Application.Inventory.Interfaces.IExternalBarcodeProvider
    {
        public bool WasCalled { get; private set; }

        public string ProviderName => "fake";

        public Task<ExternalBarcodeMetadata?> LookupAsync(string barcode, CancellationToken cancellationToken = default)
        {
            WasCalled = true;
            return Task.FromResult<ExternalBarcodeMetadata?>(
                new ExternalBarcodeMetadata(barcode, "Public Product", "Brand X", "Snacks", null, "Fake DB"));
        }
    }
}
