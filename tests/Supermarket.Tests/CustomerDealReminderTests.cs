using Supermarket.Domain.Entities;
using Supermarket.Domain.Enums;
using Supermarket.Infrastructure.Notifications;

namespace Supermarket.Tests;

public sealed class CustomerDealReminderTests
{
    // 11:00 in Sydney on 29 Dec 2026 (AEDT, UTC+11).
    private static readonly DateTime MorningUtc = new(2026, 12, 29, 0, 0, 0, DateTimeKind.Utc);
    private static readonly DateTime AfternoonUtc = new(2026, 12, 29, 4, 0, 0, DateTimeKind.Utc);
    private static readonly DateTime EveningUtc = new(2026, 12, 29, 7, 30, 0, DateTimeKind.Utc);

    [Fact]
    public void Deal_copy_uses_the_product_and_price()
    {
        var copy = CustomerDealReminderCopy.ForDeal(
            Guid.Parse("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"),
            new DateOnly(2026, 12, 29),
            DealReminderSlot.Morning,
            "Paneer Paratha",
            5.99m,
            14);

        Assert.False(string.IsNullOrWhiteSpace(copy.Title));
        Assert.Contains("Paneer Paratha", copy.Message);
    }

    [Fact]
    public async Task Empty_cart_and_list_fall_back_to_a_deal_and_skip_when_there_is_none()
    {
        await using var db = TestDbFactory.Create();
        var customer = Customer();
        db.Users.Add(customer);
        db.CustomerDeviceTokens.Add(Token(customer.Id));
        await db.SaveChangesAsync();

        var push = new RecordingPush();
        var service = Service(db, customer.Id, push);

        Assert.Equal(0, await service.SendSlotAsync(DealReminderSlot.Afternoon, AfternoonUtc, CancellationToken.None));
        Assert.Empty(push.Sent);

        await AddDealAsync(db, "Paneer Paratha", 14, 5.99m);
        Assert.Equal(1, await service.SendSlotAsync(DealReminderSlot.Afternoon, AfternoonUtc, CancellationToken.None));
        var afternoon = Assert.Single(push.Sent);
        Assert.Contains("Paneer Paratha", afternoon.Message);
        Assert.Equal("deals", afternoon.ChannelId);

        Assert.Equal(0, await service.SendSlotAsync(DealReminderSlot.Afternoon, AfternoonUtc, CancellationToken.None));
        Assert.Single(push.Sent);
    }

    [Fact]
    public async Task Afternoon_uses_the_cart_and_evening_uses_a_deal()
    {
        await using var db = TestDbFactory.Create();
        var customer = Customer();
        var store = new Store { OwnerId = Guid.NewGuid(), Name = "Ashok Bombay", IsActive = true };
        var product = new Product
        {
            StoreId = store.Id,
            Name = "Amul Cow Ghee 1L",
            Category = "Dairy",
            UnitPrice = 17.99m,
            IsActive = true
        };
        var cart = new Cart { CustomerId = customer.Id, StoreId = store.Id, IsActive = true };
        db.Users.Add(customer);
        db.Stores.Add(store);
        db.Products.Add(product);
        db.Carts.Add(cart);
        db.CartItems.Add(new CartItem { CartId = cart.Id, ProductId = product.Id, Quantity = 1 });
        db.ShoppingListItems.Add(new ShoppingListItem { CustomerId = customer.Id, Name = "milk", Quantity = 1 });
        db.CustomerDeviceTokens.Add(Token(customer.Id));
        await db.SaveChangesAsync();
        await AddDealAsync(db, "Paneer Paratha", 14, 5.99m);

        var push = new RecordingPush();
        var service = Service(db, customer.Id, push);

        Assert.Equal(1, await service.SendSlotAsync(DealReminderSlot.Afternoon, AfternoonUtc, CancellationToken.None));
        Assert.Contains("Amul Cow Ghee 1l", push.Sent[0].Message);

        Assert.Equal(1, await service.SendSlotAsync(DealReminderSlot.Evening, EveningUtc, CancellationToken.None));
        Assert.Contains("Paneer Paratha", push.Sent[1].Message);
        Assert.DoesNotContain("milk", push.Sent[1].Message);
    }

    [Fact]
    public async Task Reminders_stay_off_when_the_customer_turns_them_off()
    {
        await using var db = TestDbFactory.Create();
        var customer = Customer();
        customer.DealRemindersEnabled = false;
        db.Users.Add(customer);
        db.CustomerDeviceTokens.Add(Token(customer.Id));
        await db.SaveChangesAsync();
        await AddDealAsync(db, "Paneer Paratha", 14, 5.99m);

        var push = new RecordingPush();
        var service = Service(db, customer.Id, push);

        Assert.Equal(0, await service.SendSlotAsync(DealReminderSlot.Afternoon, AfternoonUtc, CancellationToken.None));
        Assert.Empty(push.Sent);
    }

    [Fact]
    public async Task Evening_deal_avoids_the_morning_product_when_the_list_is_empty()
    {
        await using var db = TestDbFactory.Create();
        var customer = Customer();
        db.Users.Add(customer);
        db.CustomerDeviceTokens.Add(Token(customer.Id));
        await db.SaveChangesAsync();
        await AddDealAsync(db, "Paneer Paratha", 14, 5.99m);
        await AddDealAsync(db, "Aashirvaad Atta 10kg", 8, 20.99m);

        var push = new RecordingPush();
        var service = Service(db, customer.Id, push);

        Assert.Equal(1, await service.SendSlotAsync(DealReminderSlot.Morning, MorningUtc, CancellationToken.None));
        Assert.Equal(1, await service.SendSlotAsync(DealReminderSlot.Evening, EveningUtc, CancellationToken.None));
        Assert.Equal(2, push.Sent.Count);
        var morningName = push.Sent[0].Message.Contains("Paneer Paratha") ? "Paneer Paratha" : "Aashirvaad Atta 10kg";
        var eveningName = morningName == "Paneer Paratha" ? "Aashirvaad Atta 10kg" : "Paneer Paratha";
        Assert.Contains(morningName, push.Sent[0].Message);
        Assert.Contains(eveningName, push.Sent[1].Message);
        Assert.DoesNotContain(morningName, push.Sent[1].Message);
    }

    [Fact]
    public async Task Morning_sends_a_deal_once()
    {
        await using var db = TestDbFactory.Create();
        var customer = Customer();
        db.Users.Add(customer);
        db.CustomerDeviceTokens.Add(Token(customer.Id));
        await db.SaveChangesAsync();
        await AddDealAsync(db, "Aashirvaad Atta 10kg", 5, 20.99m);

        var push = new RecordingPush();
        var service = Service(db, customer.Id, push);

        Assert.Equal(1, await service.SendSlotAsync(DealReminderSlot.Morning, MorningUtc, CancellationToken.None));
        Assert.Contains("Aashirvaad Atta 10kg", push.Sent[0].Message);
        Assert.Equal(0, await service.SendSlotAsync(DealReminderSlot.Morning, MorningUtc, CancellationToken.None));
    }

    private static CustomerDealReminderService Service(
        TestApplicationDbContext db,
        Guid customerId,
        RecordingPush push) =>
        new(
            db,
            new FakeCurrentUser(customerId, UserRole.Customer),
            push,
            Microsoft.Extensions.Logging.Abstractions.NullLogger<CustomerDealReminderService>.Instance);

    private static User Customer() => new()
    {
        Email = $"shopper-{Guid.NewGuid():N}@test.com",
        PasswordHash = "x",
        FullName = "Shopper",
        Role = UserRole.Customer,
        IsActive = true,
        DealRemindersEnabled = true
    };

    private static CustomerDeviceToken Token(Guid customerId) => new()
    {
        CustomerId = customerId,
        ExpoPushToken = "ExponentPushToken[test]"
    };

    private static async Task AddDealAsync(TestApplicationDbContext db, string name, decimal percent, decimal price)
    {
        var store = new Store { OwnerId = Guid.NewGuid(), Name = "Ashok Bombay", IsActive = true };
        var product = new Product
        {
            StoreId = store.Id,
            Name = name,
            Category = "Grocery",
            UnitPrice = price + 1,
            IsActive = true
        };
        db.Stores.Add(store);
        db.Products.Add(product);
        db.Inventory.Add(new InventoryItem
        {
            ProductId = product.Id,
            Quantity = 6,
            DiscountPercent = percent,
            DiscountedUnitPrice = price,
            ExpiryDate = new DateOnly(2027, 1, 15)
        });
        await db.SaveChangesAsync();
    }

    private sealed class RecordingPush : Supermarket.Application.Notifications.Interfaces.ICustomerPushService
    {
        public List<(string Title, string Message, string? ChannelId)> Sent { get; } = [];

        public Task RegisterTokenAsync(string expoPushToken, string? platform, CancellationToken cancellationToken = default) =>
            Task.CompletedTask;

        public Task NotifyCustomerAsync(
            Guid customerId,
            string title,
            string message,
            CancellationToken cancellationToken = default,
            NotificationType type = NotificationType.OrderUpdate,
            string? channelId = null)
        {
            Sent.Add((title, message, channelId));
            return Task.CompletedTask;
        }
    }
}
