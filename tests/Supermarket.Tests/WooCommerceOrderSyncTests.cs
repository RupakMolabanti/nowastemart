using System.Net;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Supermarket.Domain.Entities;
using Supermarket.Domain.Enums;
using Supermarket.Infrastructure.Auth;
using Supermarket.Infrastructure.WooCommerce;

namespace Supermarket.Tests;

public sealed class WooCommerceOrderSyncTests
{
    [Fact]
    public async Task SyncOrders_Imports_Sales_And_Is_Idempotent()
    {
        await using var db = TestDbFactory.Create();

        var owner = new User { Email = "wc-owner@test.com", PasswordHash = "x", FullName = "Owner", Role = UserRole.Owner, IsActive = true };
        var store = new Store { OwnerId = owner.Id, Name = "WC Store", IsActive = true };
        var product = new Product { StoreId = store.Id, Sku = "SKU-100", Name = "Test Item", Category = "General", UnitPrice = 12m, IsActive = true };
        var connection = new WooCommerceStoreConnection
        {
            StoreId = store.Id,
            SiteUrl = "https://example.com",
            ConsumerKey = "ck_test",
            ConsumerSecret = "cs_test",
            IsActive = true
        };

        db.Users.Add(owner);
        db.Stores.Add(store);
        db.Products.Add(product);
        db.WooCommerceStoreConnections.Add(connection);
        await db.SaveChangesAsync();

        var ordersJson = """
            [
              {
                "id": 501,
                "status": "completed",
                "date_created_gmt": "2026-06-01T10:30:00",
                "line_items": [
                  { "id": 901, "product_id": 1, "sku": "SKU-100", "quantity": 2, "price": "12.00" }
                ]
              }
            ]
            """;

        var handler = new FakeWooCommerceHandler(_ => new HttpResponseMessage(HttpStatusCode.OK)
        {
            Content = new StringContent(ordersJson, Encoding.UTF8, "application/json")
        });

        var client = new WooCommerceApiClient(new HttpClient(handler), NullLogger<WooCommerceApiClient>.Instance);
        var service = new WooCommerceIntegrationService(
            db,
            new StoreScopeService(db, new FakeCurrentUser(owner.Id, UserRole.Owner)),
            client,
            Options.Create(new WooCommerceOptions()),
            new PasswordHasherAdapter(),
            NullLogger<WooCommerceIntegrationService>.Instance);

        var first = await service.SyncOrdersAsync(store.Id);
        var second = await service.SyncOrdersAsync(store.Id);

        Assert.Equal(1, first.OrdersProcessed);
        Assert.Equal(1, first.SalesImported);
        Assert.Equal(0, first.SkippedLineItems);
        Assert.Equal(1, second.AlreadyImported);
        Assert.Equal(0, second.SalesImported);

        var sales = db.SaleEvents.Where(s => s.StoreId == store.Id).ToList();
        Assert.Single(sales);
        Assert.Equal("woocommerce", sales[0].Source);
        Assert.Equal("wc:501:901", sales[0].ExternalRef);
        Assert.Equal(2, sales[0].Quantity);
    }

    [Fact]
    public async Task SyncOrders_Skips_Lines_Without_Catalog_Product()
    {
        await using var db = TestDbFactory.Create();

        var owner = new User { Email = "wc-owner2@test.com", PasswordHash = "x", FullName = "Owner", Role = UserRole.Owner, IsActive = true };
        var store = new Store { OwnerId = owner.Id, Name = "WC Store", IsActive = true };
        var connection = new WooCommerceStoreConnection
        {
            StoreId = store.Id,
            SiteUrl = "https://example.com",
            ConsumerKey = "ck_test",
            ConsumerSecret = "cs_test",
            IsActive = true
        };

        db.Users.Add(owner);
        db.Stores.Add(store);
        db.WooCommerceStoreConnections.Add(connection);
        await db.SaveChangesAsync();

        var ordersJson = """
            [
              {
                "id": 502,
                "status": "completed",
                "date_created_gmt": "2026-06-02T08:00:00",
                "line_items": [
                  { "id": 902, "product_id": 99, "sku": "MISSING-SKU", "quantity": 1, "price": "5.00" }
                ]
              }
            ]
            """;

        var handler = new FakeWooCommerceHandler(_ => new HttpResponseMessage(HttpStatusCode.OK)
        {
            Content = new StringContent(ordersJson, Encoding.UTF8, "application/json")
        });

        var client = new WooCommerceApiClient(new HttpClient(handler), NullLogger<WooCommerceApiClient>.Instance);
        var service = new WooCommerceIntegrationService(
            db,
            new StoreScopeService(db, new FakeCurrentUser(owner.Id, UserRole.Owner)),
            client,
            Options.Create(new WooCommerceOptions()),
            new PasswordHasherAdapter(),
            NullLogger<WooCommerceIntegrationService>.Instance);

        var result = await service.SyncOrdersAsync(store.Id);

        Assert.Equal(0, result.SalesImported);
        Assert.Equal(1, result.SkippedLineItems);
        Assert.Empty(db.SaleEvents);
    }

    private sealed class FakeWooCommerceHandler : HttpMessageHandler
    {
        private readonly Func<HttpRequestMessage, HttpResponseMessage> _responder;

        public FakeWooCommerceHandler(Func<HttpRequestMessage, HttpResponseMessage> responder) => _responder = responder;

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
            => Task.FromResult(_responder(request));
    }
}
