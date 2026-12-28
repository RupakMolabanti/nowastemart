using Microsoft.Extensions.Logging.Abstractions;
using Supermarket.Domain.Entities;
using Supermarket.Domain.Enums;
using Supermarket.Infrastructure.Comms;

namespace Supermarket.Tests;

public sealed class OwnerEndOfDayEmailTests
{
    // 21:30 in Melbourne on 29 Dec 2026 (AEDT, UTC+11).
    private static readonly DateTime EveningUtc = new(2026, 12, 29, 10, 30, 0, DateTimeKind.Utc);

    [Fact]
    public void Body_lists_completed_orders_stock_and_tomorrow_attention()
    {
        var body = OwnerEndOfDayEmail.BuildBody(
            "Corner Store",
            new DateOnly(2026, 12, 29),
            [new OwnerEndOfDayEmail.CompletedOrder("ABCD1234", "Pickup", 18.5m)],
            [new OwnerEndOfDayEmail.StockLine("Milk 2L", 12, "Dairy Co", "INV-9")],
            [new OwnerEndOfDayEmail.AttentionLine("Low stock", "Bread — 2 left")]);

        Assert.Contains("Orders completed today: 1", body);
        Assert.Contains("#ABCD1234", body);
        Assert.Contains("Milk 2L × 12 — Dairy Co (INV-9)", body);
        Assert.Contains("Low stock: Bread — 2 left", body);
        Assert.Contains("https://manager.nowastemart.com", body);
    }

    [Fact]
    public async Task Sends_once_for_the_store_local_day()
    {
        await using var db = TestDbFactory.Create();
        var owner = new User
        {
            Email = "owner-eod@test.com",
            PasswordHash = "x",
            FullName = "Owner",
            Role = UserRole.Owner,
            IsActive = true
        };
        var customer = new User
        {
            Email = "shopper-eod@test.com",
            PasswordHash = "x",
            FullName = "Shopper",
            Role = UserRole.Customer,
            IsActive = true
        };
        var store = new Store
        {
            OwnerId = owner.Id,
            Name = "Corner Store",
            IsActive = true,
            TimeZoneId = "Australia/Melbourne"
        };
        var milk = Product(store.Id, "Milk 2L");
        var bread = Product(store.Id, "Bread");
        var missingDate = Product(store.Id, "Yoghurt");

        var completed = new Order
        {
            CustomerId = customer.Id,
            StoreId = store.Id,
            Status = OrderStatus.Delivered,
            FulfillmentType = FulfillmentType.StorePickup,
            PaymentMethod = PaymentMethod.PayInStore,
            PaymentStatus = PaymentStatus.NotRequired,
            TotalAmount = 18.50m,
            PlacedAtUtc = EveningUtc.AddHours(-4)
        };
        var open = new Order
        {
            CustomerId = customer.Id,
            StoreId = store.Id,
            Status = OrderStatus.Placed,
            FulfillmentType = FulfillmentType.StoreDelivery,
            PaymentMethod = PaymentMethod.PayInStore,
            PaymentStatus = PaymentStatus.NotRequired,
            TotalAmount = 9m,
            PlacedAtUtc = EveningUtc.AddHours(-1)
        };

        db.Users.AddRange(owner, customer);
        db.Stores.Add(store);
        db.Products.AddRange(milk, bread, missingDate);
        db.Orders.AddRange(completed, open);
        db.OrderStatusHistories.Add(new OrderStatusHistory
        {
            OrderId = completed.Id,
            Status = OrderStatus.Delivered,
            CreatedAtUtc = EveningUtc.AddHours(-2)
        });
        db.Inventory.AddRange(
            new InventoryItem
            {
                ProductId = milk.Id,
                Quantity = 8,
                ExpiryDate = new DateOnly(2026, 12, 30)
            },
            new InventoryItem
            {
                ProductId = bread.Id,
                Quantity = 2,
                ExpiryDate = new DateOnly(2027, 2, 1)
            },
            new InventoryItem
            {
                ProductId = missingDate.Id,
                Quantity = 4,
                NeedsOwnerExpiry = true,
                ExpiryDate = new DateOnly(2027, 1, 1)
            });
        db.StockReceipts.Add(new StockReceipt
        {
            StoreId = store.Id,
            ProductId = milk.Id,
            InventoryItemId = Guid.NewGuid(),
            SupplierName = "Dairy Co",
            InvoiceNumber = "INV-9",
            Quantity = 12,
            UnitCostPrice = 1.2m,
            ExpiryDate = new DateOnly(2026, 12, 30),
            ReceivedAtUtc = EveningUtc.AddHours(-3)
        });
        db.StockReceipts.Add(new StockReceipt
        {
            StoreId = store.Id,
            ProductId = bread.Id,
            InventoryItemId = null,
            SupplierName = "History only",
            Quantity = 40,
            UnitCostPrice = 1m,
            ExpiryDate = new DateOnly(2027, 1, 1),
            ReceivedAtUtc = EveningUtc.AddHours(-3)
        });
        await db.SaveChangesAsync();

        var email = new FakeEmailSender();
        var service = new OwnerEndOfDayEmailService(
            db,
            email,
            NullLogger<OwnerEndOfDayEmailService>.Instance);

        var first = await service.SendDueEmailsAsync(EveningUtc);
        var second = await service.SendDueEmailsAsync(EveningUtc);

        Assert.Equal(1, first);
        Assert.Equal(0, second);
        var message = Assert.Single(email.Sent);
        Assert.Equal("owner-eod@test.com", message.To);
        Assert.Contains("End of day — Corner Store", message.Subject);
        Assert.Contains("Orders completed today: 1", message.Body);
        Assert.Contains("Milk 2L × 12 — Dairy Co (INV-9)", message.Body);
        Assert.DoesNotContain("History only", message.Body);
        Assert.Contains("Open order:", message.Body);
        Assert.Contains("Milk 2L — expires tomorrow", message.Body);
        Assert.Contains("Expiry date missing: Yoghurt", message.Body);
        Assert.Contains("Low stock: Bread — 2 left", message.Body);
        Assert.Equal(new DateOnly(2026, 12, 29), store.EndOfDayEmailSentOn);
    }

    private static Product Product(Guid storeId, string name) => new()
    {
        StoreId = storeId,
        Name = name,
        Category = "Grocery",
        UnitPrice = 2m,
        IsActive = true
    };
}
