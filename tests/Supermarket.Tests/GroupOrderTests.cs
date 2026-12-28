using Microsoft.EntityFrameworkCore;
using Supermarket.Application.Orders.Models;
using Supermarket.Domain.Entities;
using Supermarket.Domain.Enums;
using Supermarket.Infrastructure.Customer;

namespace Supermarket.Tests;

public sealed class GroupOrderTests
{
    [Fact]
    public async Task Items_from_two_stores_open_two_group_orders_and_leave_personal_carts_alone()
    {
        await using var db = TestDbFactory.Create();
        var host = Customer("Host");
        var member = Customer("Member");
        var storeA = Store("Ashok Bombay");
        var storeB = Store("Second Store");
        var milk = Product(storeA, "Milk");
        var rice = Product(storeB, "Rice");
        db.Users.AddRange(host, member);
        db.Stores.AddRange(storeA, storeB);
        db.Products.AddRange(milk, rice);
        db.Inventory.AddRange(Stock(milk, 5), Stock(rice, 5));
        db.Carts.Add(new Cart { CustomerId = host.Id, StoreId = storeA.Id, IsActive = true });
        await db.SaveChangesAsync();
        db.CartItems.Add(new CartItem { CartId = db.Carts.Single().Id, ProductId = milk.Id, Quantity = 1 });
        await db.SaveChangesAsync();

        var hostGroups = Service(db, host);
        var created = await hostGroups.CreateAsync("Home");
        var joined = await Service(db, member).JoinAsync(created.InviteToken!);
        Assert.Equal(2, joined.Members.Count);

        var afterMilk = await hostGroups.AddItemAsync(created.GroupId, milk.Id, 1);
        var afterRice = await Service(db, member).AddItemAsync(created.GroupId, rice.Id, 2);

        Assert.Equal(2, afterRice.OpenOrders.Count);
        Assert.Contains(afterRice.OpenOrders, o => o.StoreName == "Ashok Bombay");
        Assert.Contains(afterRice.OpenOrders, o => o.StoreName == "Second Store" && o.Items.Single().AddedByFirstName == "Member");
        Assert.Equal("Added to the Second Store group order.", afterRice.AddedNotice);
        Assert.Equal(1, await db.CartItems.CountAsync());
        Assert.Single(afterMilk.OpenOrders);
    }

    [Fact]
    public async Task Host_can_choose_another_payer_and_only_one_payment_can_start()
    {
        await using var db = TestDbFactory.Create();
        var host = Customer("Host");
        var member = Customer("Member");
        var store = Store("Ashok Bombay");
        var milk = Product(store, "Milk");
        db.Users.AddRange(host, member);
        db.Stores.Add(store);
        db.Products.Add(milk);
        db.Inventory.Add(Stock(milk, 5));
        await db.SaveChangesAsync();

        var hostGroups = Service(db, host);
        var created = await hostGroups.CreateAsync("Home");
        await Service(db, member).JoinAsync(created.InviteToken!);
        var detail = await hostGroups.AddItemAsync(created.GroupId, milk.Id, 1);
        var groupOrderId = detail.OpenOrders.Single().GroupOrderId;

        var outsiderPay = await Service(db, member).GetAsync(created.GroupId);
        Assert.False(outsiderPay.OpenOrders.Single().CanPay);

        detail = await hostGroups.SetBackupPayerAsync(created.GroupId, groupOrderId, member.Id);
        Assert.True(detail.OpenOrders.Single().CanPay);
        var memberView = await Service(db, member).GetAsync(created.GroupId);
        Assert.True(memberView.OpenOrders.Single().CanPay);

        var hostOrders = CustomerCommerceTestFactory.CreateOrderService(db, host);
        var pickupAt = DateTime.UtcNow.AddHours(3);
        var placed = await hostOrders.PlaceOrderAsync(new PlaceOrderRequest(
            store.Id,
            FulfillmentType.StorePickup,
            PaymentMethod.OnlineCard,
            pickupAt,
            null,
            null,
            GroupOrderId: groupOrderId));

        Assert.Equal(PaymentStatus.Pending, placed.PaymentStatus);
        var locked = await db.GroupOrders.SingleAsync(o => o.Id == groupOrderId);
        Assert.Equal(GroupOrderStatus.CheckingOut, locked.Status);
        Assert.Equal(host.Id, locked.CheckoutUserId);

        var memberOrders = CustomerCommerceTestFactory.CreateOrderService(db, member);
        var error = await Assert.ThrowsAsync<InvalidOperationException>(() => memberOrders.PlaceOrderAsync(new PlaceOrderRequest(
            store.Id,
            FulfillmentType.StorePickup,
            PaymentMethod.OnlineCard,
            pickupAt,
            null,
            null,
            GroupOrderId: groupOrderId)));
        Assert.Contains("already paying", error.Message);
        Assert.Equal(1, await db.Orders.CountAsync());
        Assert.Equal(0, await db.Carts.CountAsync(c => c.CustomerId == host.Id));

        var secondHostPay = await Assert.ThrowsAsync<InvalidOperationException>(() => hostOrders.PlaceOrderAsync(new PlaceOrderRequest(
            store.Id,
            FulfillmentType.StorePickup,
            PaymentMethod.OnlineCard,
            pickupAt,
            null,
            null,
            GroupOrderId: groupOrderId)));
        Assert.Contains("already in progress", secondHostPay.Message);
        Assert.Equal(1, await db.Orders.CountAsync());

        await hostOrders.CancelMyOrderAsync(placed.OrderId);
        var reopened = await db.GroupOrders.SingleAsync(o => o.Id == groupOrderId);
        Assert.Equal(GroupOrderStatus.Open, reopened.Status);
        Assert.Null(reopened.CheckoutUserId);

        var memberPlaced = await memberOrders.PlaceOrderAsync(new PlaceOrderRequest(
            store.Id,
            FulfillmentType.StorePickup,
            PaymentMethod.OnlineCard,
            pickupAt,
            null,
            null,
            GroupOrderId: groupOrderId));
        Assert.Equal(PaymentStatus.Pending, memberPlaced.PaymentStatus);
        var memberLock = await db.GroupOrders.SingleAsync(o => o.Id == groupOrderId);
        Assert.Equal(member.Id, memberLock.CheckoutUserId);

        var hostAfterMember = await Assert.ThrowsAsync<InvalidOperationException>(() => hostOrders.PlaceOrderAsync(new PlaceOrderRequest(
            store.Id,
            FulfillmentType.StorePickup,
            PaymentMethod.OnlineCard,
            pickupAt,
            null,
            null,
            GroupOrderId: groupOrderId)));
        Assert.Contains("already paying", hostAfterMember.Message);
        Assert.Equal(1, await db.Orders.CountAsync(o => o.Status != OrderStatus.Cancelled));
    }

    private static GroupOrderService Service(TestApplicationDbContext db, User user) =>
        new(db, new FakeCurrentUser(user.Id, UserRole.Customer), new FakeCustomerPushService());

    private static User Customer(string name) => new()
    {
        Email = $"{name.ToLowerInvariant()}-{Guid.NewGuid():N}@test.com",
        PasswordHash = "x",
        FullName = name,
        Role = UserRole.Customer,
        IsActive = true
    };

    private static Store Store(string name) => new()
    {
        OwnerId = Guid.NewGuid(),
        Name = name,
        IsActive = true,
        PickupEnabled = true
    };

    private static Product Product(Store store, string name) => new()
    {
        StoreId = store.Id,
        Name = name,
        Category = "Grocery",
        UnitPrice = 4m,
        IsActive = true
    };

    private static InventoryItem Stock(Product product, int quantity) => new()
    {
        ProductId = product.Id,
        Quantity = quantity,
        ExpiryDate = new DateOnly(2027, 1, 15)
    };
}
