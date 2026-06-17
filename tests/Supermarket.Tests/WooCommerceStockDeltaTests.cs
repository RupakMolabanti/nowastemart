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

public sealed class WooCommerceStockDeltaTests
{
    [Theory]
    [InlineData(null, 10, null)]
    [InlineData(10, 10, null)]
    [InlineData(10, 12, null)]
    [InlineData(10, 7, 3)]
    public void InferSoldUnits_Works(int? baseline, int newQty, int? expected)
    {
        Assert.Equal(expected, WooCommerceStockDelta.InferSoldUnits(baseline, newQty));
    }

    [Fact]
    public async Task Catalog_Sync_Infers_Sales_When_Stock_Decreases()
    {
        await using var db = TestDbFactory.Create();

        var owner = new User { Email = "delta@test.com", PasswordHash = "x", FullName = "Owner", Role = UserRole.Owner, IsActive = true };
        var store = new Store { OwnerId = owner.Id, Name = "Store", IsActive = true };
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

        var firstJson = """
            [
              {
                "id": 1,
                "name": "Milk",
                "sku": "MILK-1",
                "price": "20.00",
                "stock_quantity": 10,
                "manage_stock": true,
                "categories": [{ "name": "Dairy" }]
              }
            ]
            """;

        var secondJson = """
            [
              {
                "id": 1,
                "name": "Milk",
                "sku": "MILK-1",
                "price": "20.00",
                "stock_quantity": 7,
                "manage_stock": true,
                "categories": [{ "name": "Dairy" }]
              }
            ]
            """;

        var call = 0;
        var handler = new FakeHandler(_ =>
        {
            call++;
            var body = call == 1 ? firstJson : secondJson;
            return new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent(body, Encoding.UTF8, "application/json")
            };
        });

        var client = new WooCommerceApiClient(new HttpClient(handler), NullLogger<WooCommerceApiClient>.Instance);
        var service = new WooCommerceIntegrationService(
            db,
            new StoreScopeService(db, new FakeCurrentUser(owner.Id, UserRole.Owner)),
            client,
            Options.Create(new WooCommerceOptions()),
            new PasswordHasherAdapter(),
            NullLogger<WooCommerceIntegrationService>.Instance);

        var first = await service.SyncCatalogAsync(store.Id);
        var second = await service.SyncCatalogAsync(store.Id);

        Assert.Equal(0, first.SalesInferredFromStock);
        Assert.Equal(3, second.SalesInferredFromStock);

        var sales = await db.SaleEvents.Where(s => s.StoreId == store.Id).ToListAsync();
        Assert.Single(sales);
        Assert.Equal(3, sales[0].Quantity);
        Assert.Equal("wc-stock-delta", sales[0].Source);
    }

    private sealed class FakeHandler : HttpMessageHandler
    {
        private readonly Func<HttpRequestMessage, HttpResponseMessage> _respond;

        public FakeHandler(Func<HttpRequestMessage, HttpResponseMessage> respond) => _respond = respond;

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
            => Task.FromResult(_respond(request));
    }
}
