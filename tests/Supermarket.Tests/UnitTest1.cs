using Microsoft.EntityFrameworkCore;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Application.Common.Models;
using Supermarket.Application.Common.Validation;
using Supermarket.Application.Inventory.Models;
using Supermarket.Application.Inventory.Validation;
using Supermarket.Application.Notifications.Interfaces;
using Supermarket.Domain.Entities;
using Supermarket.Domain.Enums;
using Supermarket.Infrastructure.Auth;
using Supermarket.Application.Auth.Interfaces;
using Supermarket.Infrastructure.Customer;
using Supermarket.Infrastructure.Inventory;
using Supermarket.Infrastructure.Orders;
using Supermarket.Infrastructure.Stores;

namespace Supermarket.Tests;

public sealed class StoreScopeServiceTests
{
    [Fact]
    public async Task Owner_Cannot_Access_Other_Owner_Store()
    {
        await using var db = TestDbFactory.Create();

        var ownerA = new User { Email = "a@x.com", PasswordHash = "x", FullName = "A", Role = UserRole.Owner, IsActive = true };
        var ownerB = new User { Email = "b@x.com", PasswordHash = "x", FullName = "B", Role = UserRole.Owner, IsActive = true };

        var storeA = new Store { OwnerId = ownerA.Id, Name = "Store A", IsActive = true };
        var storeB = new Store { OwnerId = ownerB.Id, Name = "Store B", IsActive = true };

        db.Users.AddRange(ownerA, ownerB);
        db.Stores.AddRange(storeA, storeB);
        await db.SaveChangesAsync();

        var service = new StoreScopeService(db, new FakeCurrentUser(ownerA.Id, UserRole.Owner));

        await service.EnsureCanAccessStoreAsync(storeA.Id);
        await Assert.ThrowsAsync<UnauthorizedAccessException>(() => service.EnsureCanAccessStoreAsync(storeB.Id));
    }

    [Fact]
    public async Task Admin_Can_Access_All_Stores()
    {
        await using var db = TestDbFactory.Create();

        var owner = new User { Email = "owner@x.com", PasswordHash = "x", FullName = "Owner", Role = UserRole.Owner, IsActive = true };
        var admin = new User { Email = "admin@x.com", PasswordHash = "x", FullName = "Admin", Role = UserRole.Admin, IsActive = true };

        var store1 = new Store { OwnerId = owner.Id, Name = "S1", IsActive = true };
        var store2 = new Store { OwnerId = owner.Id, Name = "S2", IsActive = true };

        db.Users.AddRange(owner, admin);
        db.Stores.AddRange(store1, store2);
        await db.SaveChangesAsync();

        var service = new StoreScopeService(db, new FakeCurrentUser(admin.Id, UserRole.Admin));
        var ids = await service.GetAccessibleStoreIdsAsync();

        Assert.Contains(store1.Id, ids);
        Assert.Contains(store2.Id, ids);

        await service.EnsureCanAccessStoreAsync(store1.Id);
        await service.EnsureCanAccessStoreAsync(store2.Id);
    }
}

public sealed class StoreProvisioningServiceTests
{
    [Fact]
    public async Task Owner_Can_Create_One_Store_Only()
    {
        await using var db = TestDbFactory.Create();

        var owner = new User { Email = "owner@x.com", PasswordHash = "x", FullName = "Owner", Role = UserRole.Owner, IsActive = true };
        db.Users.Add(owner);
        await db.SaveChangesAsync();

        var service = new StoreProvisioningService(
            db,
            new FakeCurrentUser(owner.Id, UserRole.Owner),
            new CreateStoreRequestValidator(),
            new FakeStoreGeocoder());

        var created = await service.CreateForCurrentOwnerAsync(
            new CreateStoreRequest("My Store", "my-store", "Sydney"));

        Assert.Equal("My Store", created.Name);

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            service.CreateForCurrentOwnerAsync(new CreateStoreRequest("Second", "second-store")));
    }
}

public sealed class OwnerExpiryManagementTests
{
    [Fact]
    public async Task Owner_Can_Set_Expiry_For_Synced_Product_Without_WooCommerce_Expiry()
    {
        await using var db = TestDbFactory.Create();

        var owner = new User { Email = "owner@x.com", PasswordHash = "x", FullName = "Owner", Role = UserRole.Owner, IsActive = true };
        var store = new Store { OwnerId = owner.Id, Name = "Shop", ExternalStoreCode = "shop", IsActive = true };
        var product = new Product { StoreId = store.Id, Name = "Milk", Category = "Dairy", Sku = "1004", UnitPrice = 5m, IsActive = true };
        var inventory = new InventoryItem
        {
            ProductId = product.Id,
            Quantity = 12,
            ExpiryDate = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(90)),
            LotNumber = "WC-SYNC",
            NeedsOwnerExpiry = true
        };

        db.Users.Add(owner);
        db.Stores.Add(store);
        db.Products.Add(product);
        db.Inventory.Add(inventory);
        await db.SaveChangesAsync();

        var scope = new StoreScopeService(db, new FakeCurrentUser(owner.Id, UserRole.Owner));
        var service = new InventoryService(
            db,
            scope,
            new FakeCurrentUser(owner.Id, UserRole.Owner),
            new SetExpiryBySkuRequestValidator(),
            new SetExpiryByBarcodeRequestValidator(),
            new ReceiveStockByBarcodeRequestValidator(),
            new ReceiveStockBatchRequestValidator(),
            new OwnerProductCatalogService(db, scope),
            new FakeWooCommerceIntegrationService(),
            new FakeProductImageAutoFillService(),
            new FakeEmailSender(),
            new FakeStockWatchService(),
            new FakeImperfectSaleWatchService(),
            Microsoft.Extensions.Logging.Abstractions.NullLogger<InventoryService>.Instance);

        var expiry = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(5));
        var result = await service.SetExpiryBySkuAsync(new SetExpiryBySkuRequest(store.Id, "1004", expiry));

        Assert.Equal(expiry, result.ExpiryDate);
        Assert.Equal(0m, result.DiscountPercent);

        var updated = await db.Inventory.FirstAsync(i => i.Id == inventory.Id);
        Assert.False(updated.NeedsOwnerExpiry);
        Assert.True(updated.IsManualExpiryOverride);
    }
}

public sealed class OwnerProductCatalogTests
{
    [Fact]
    public async Task Lists_Products_With_Stock_And_Image_For_Store()
    {
        await using var db = TestDbFactory.Create();

        var owner = new User { Email = "owner@x.com", PasswordHash = "x", FullName = "Owner", Role = UserRole.Owner, IsActive = true };
        var store = new Store { OwnerId = owner.Id, Name = "Shop", ExternalStoreCode = "shop", IsActive = true };
        var product = new Product
        {
            StoreId = store.Id,
            Name = "Milk",
            Category = "Dairy",
            Sku = "1004",
            UnitPrice = 5.99m,
            ImageUrl = "https://example.com/milk.jpg",
            IsActive = true
        };
        var inventory = new InventoryItem
        {
            ProductId = product.Id,
            Quantity = 10,
            ExpiryDate = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(3)),
            NeedsOwnerExpiry = false
        };

        db.Users.Add(owner);
        db.Stores.Add(store);
        db.Products.Add(product);
        db.Inventory.Add(inventory);
        await db.SaveChangesAsync();

        var service = new OwnerProductCatalogService(db, new StoreScopeService(db, new FakeCurrentUser(owner.Id, UserRole.Owner)));
        var result = await service.ListProductsAsync(store.Id, null, 1, 24);

        Assert.Equal(1, result.TotalCount);
        Assert.Equal("1004", result.Items[0].Sku);
        Assert.Equal("https://example.com/milk.jpg", result.Items[0].ImageUrl);
        Assert.Equal(10, result.Items[0].StockOnHand);
    }
}

public sealed class CustomerCommerceServiceTests
{
    [Fact]
    public async Task SchedulePickup_Clears_Cart_And_Defers_Owner_Until_Paid()
    {
        await using var db = TestDbFactory.Create();

        var owner = new User { Email = "owner@test.com", PasswordHash = "x", FullName = "Owner", Role = UserRole.Owner, IsActive = true };
        var customer = new User
        {
            Email = "customer@test.com",
            PasswordHash = "x",
            FullName = "Customer",
            PhoneNumber = "0400000000",
            Role = UserRole.Customer,
            IsActive = true
        };

        var store = new Store { OwnerId = owner.Id, Name = "Main Store", IsActive = true };

        var product = new Product
        {
            StoreId = store.Id,
            Name = "Yogurt",
            Category = "Dairy",
            UnitPrice = 10m,
            IsActive = true
        };

        var inventory = new InventoryItem
        {
            ProductId = product.Id,
            Quantity = 10,
            ReservedQuantity = 0,
            ExpiryDate = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(2)),
            DiscountPercent = 20m,
            DiscountedUnitPrice = 8m,
            IsDamaged = false
        };

        db.Users.AddRange(owner, customer);
        db.Stores.Add(store);
        db.Products.Add(product);
        db.Inventory.Add(inventory);
        await db.SaveChangesAsync();

        var commerce = CustomerCommerceTestFactory.CreateCustomerCommerce(db, customer);

        await commerce.AddToCartAsync(product.Id, 2);

        var cart = await commerce.GetActiveCartAsync(store.Id);
        Assert.NotNull(cart);
        Assert.Equal("Main Store", cart!.StoreName);
        Assert.Single(cart.Items);
        Assert.Equal("Yogurt", cart.Items[0].ProductName);
        Assert.Equal(2, cart.Items[0].Quantity);
        Assert.Equal(8.10m, cart.Items[0].DiscountedUnitPrice);

        var pickupAt = DateTime.UtcNow.AddHours(3);
        var visit = await commerce.SchedulePickupAsync(store.Id, pickupAt, "Please keep chilled");

        Assert.Equal(store.Id, visit.StoreId);
        Assert.Single(visit.Items);
        Assert.Equal("Yogurt", visit.Items[0].ProductName);
        Assert.Equal(2, visit.Items[0].Quantity);

        var cartUntilPaid = await commerce.GetActiveCartAsync(store.Id);
        Assert.NotNull(cartUntilPaid);
        Assert.Single(cartUntilPaid!.Items);

        // Click & collect requires online payment — store is not notified until paid.
        var ownerNotificationBeforePay = await db.Notifications.AsNoTracking()
            .FirstOrDefaultAsync(n => n.UserId == owner.Id && n.Type == NotificationType.OrderUpdate);
        Assert.Null(ownerNotificationBeforePay);

        var placed = await db.Orders.AsNoTracking().FirstAsync(o => o.StoreId == store.Id);
        Assert.Equal(PaymentMethod.OnlineCard, placed.PaymentMethod);
        Assert.Equal(PaymentStatus.Pending, placed.PaymentStatus);

        var orders = CustomerCommerceTestFactory.CreateOrderService(db, customer);
        // Simulate Stripe marking the order paid, then store notify.
        var tracked = await db.Orders.FirstAsync(o => o.Id == placed.Id);
        tracked.PaymentStatus = PaymentStatus.Paid;
        await db.SaveChangesAsync();
        await orders.NotifyStoreOfPaidOrderAsync(placed.Id);
        await orders.NotifyStoreOfPaidOrderAsync(placed.Id);

        var clearedCart = await commerce.GetActiveCartAsync(store.Id);
        Assert.Null(clearedCart);

        var ownerNotifications = await db.Notifications.AsNoTracking()
            .Where(n => n.UserId == owner.Id && n.Type == NotificationType.OrderUpdate)
            .ToListAsync();
        Assert.Single(ownerNotifications);

        var ownerNotification = ownerNotifications[0];
        Assert.Contains("Yogurt", ownerNotification.Message);
        Assert.Contains("Customer", ownerNotification.Message);

        var updatedInventory = await db.Inventory.AsNoTracking().FirstAsync(i => i.Id == inventory.Id);
        Assert.Equal(10, updatedInventory.Quantity);
    }

    [Fact]
    public async Task AddToCart_Increments_Quantity_For_Existing_Item()
    {
        await using var db = TestDbFactory.Create();

        var customer = new User
        {
            Email = "customer2@test.com",
            PasswordHash = "x",
            FullName = "Customer",
            Role = UserRole.Customer,
            IsActive = true
        };

        var store = new Store { Name = "Main Store", IsActive = true };
        var product = new Product
        {
            StoreId = store.Id,
            Name = "Milk",
            Category = "Dairy",
            UnitPrice = 5m,
            IsActive = true
        };

        db.Users.Add(customer);
        db.Stores.Add(store);
        db.Products.Add(product);
        db.Inventory.Add(new InventoryItem
        {
            ProductId = product.Id,
            Quantity = 20,
            ReservedQuantity = 0,
            ExpiryDate = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(5)),
            DiscountPercent = 0m,
            DiscountedUnitPrice = 5m,
            IsDamaged = false
        });
        await db.SaveChangesAsync();

        var commerce = CustomerCommerceTestFactory.CreateCustomerCommerce(db, customer);

        await commerce.AddToCartAsync(product.Id, 2);
        await commerce.AddToCartAsync(product.Id, 3);

        var cart = await commerce.GetActiveCartAsync(store.Id);
        Assert.NotNull(cart);
        Assert.Single(cart!.Items);
        Assert.Equal(5, cart.Items[0].Quantity);
    }
}

internal sealed class FakeStoreScopeService : IStoreScopeService
{
    public bool CanAccessAllStores => false;

    public Task EnsureCanAccessStoreAsync(Guid storeId, CancellationToken cancellationToken = default)
        => Task.CompletedTask;

    public Task<IReadOnlyList<Guid>> GetAccessibleStoreIdsAsync(CancellationToken cancellationToken = default)
        => Task.FromResult<IReadOnlyList<Guid>>(Array.Empty<Guid>());
}

internal sealed class FakeCustomerPushService : ICustomerPushService
{
    public Task RegisterTokenAsync(string expoPushToken, string? platform, CancellationToken cancellationToken = default)
        => Task.CompletedTask;

    public Task NotifyCustomerAsync(
        Guid customerId,
        string title,
        string message,
        CancellationToken cancellationToken = default,
        Supermarket.Domain.Enums.NotificationType type = Supermarket.Domain.Enums.NotificationType.OrderUpdate,
        string? channelId = null)
        => Task.CompletedTask;
}

internal sealed class FakeStoreGeocoder : Supermarket.Application.Stores.Interfaces.IStoreGeocoder
{
    public Task<(double Latitude, double Longitude)?> GeocodeAsync(
        string? addressLine1,
        string? city,
        string? postalCode,
        CancellationToken cancellationToken = default)
        => Task.FromResult<(double, double)?>((-33.8688, 151.2093));
}

internal sealed class FakeCustomerWalletService : Supermarket.Application.Wallet.Interfaces.ICustomerWalletService
{
    public Task<Supermarket.Application.Wallet.Models.CustomerWalletDto> GetMineAsync(
        Guid? storeId = null,
        CancellationToken cancellationToken = default)
        => throw new NotSupportedException();

    public Task<decimal> GetBalanceAsync(Guid customerId, Guid storeId, CancellationToken cancellationToken = default)
        => Task.FromResult(0m);

    public Task<decimal> DebitAsync(
        Guid customerId,
        Guid storeId,
        decimal amount,
        string reason,
        Guid? orderId,
        CancellationToken cancellationToken = default)
        => Task.FromResult(0m);

    public Task CreditAsync(
        Guid customerId,
        Guid storeId,
        decimal amount,
        string reason,
        Guid? orderId,
        CancellationToken cancellationToken = default)
        => Task.CompletedTask;

    public Task<IReadOnlyList<Supermarket.Application.Wallet.Models.StoreCustomerCreditDto>> ListStoreCreditsAsync(
        Guid storeId,
        CancellationToken cancellationToken = default)
        => Task.FromResult<IReadOnlyList<Supermarket.Application.Wallet.Models.StoreCustomerCreditDto>>([]);
}

internal sealed class FakeStripePaymentLookup : Supermarket.Application.Payments.Interfaces.IStripePaymentLookup
{
    public Task<string?> GetPaymentIntentStatusAsync(string paymentIntentId, CancellationToken cancellationToken = default)
        => Task.FromResult<string?>(null);
}

internal sealed class FakeDoorDashDriveService : Supermarket.Application.Delivery.Interfaces.IDoorDashDriveService
{
    public bool IsConfigured => false;

    public Task<Supermarket.Application.Delivery.Interfaces.DoorDashQuoteResult> QuoteAsync(
        Store store,
        string externalDeliveryId,
        Supermarket.Application.Delivery.Interfaces.DoorDashDropoffHint dropoff,
        decimal orderValueAud,
        string? dropoffGivenName,
        string? dropoffInstructions,
        bool contactless,
        CancellationToken cancellationToken = default)
        => throw new InvalidOperationException("DoorDash delivery is not configured.");

    public Task<Supermarket.Application.Delivery.Interfaces.DoorDashQuoteResult> BookAsync(
        Order order,
        Store store,
        User customer,
        CancellationToken cancellationToken = default)
        => throw new InvalidOperationException("DoorDash delivery is not configured.");

    public Task CancelAsync(Order order, CancellationToken cancellationToken = default)
        => Task.CompletedTask;

    public bool IsWebhookAuthorized(string? authorizationHeader) => true;

    public Task ApplyWebhookAsync(string json, CancellationToken cancellationToken = default)
        => Task.CompletedTask;
}

internal static class CustomerCommerceTestFactory
{
    public static OrderService CreateOrderService(TestApplicationDbContext db, User customer)
    {
        return new OrderService(
            db,
            new FakeCurrentUser(customer.Id, UserRole.Customer),
            new FakeStoreScopeService(),
            new FakeEmailSender(),
            new FakeCustomerPushService(),
            new FakeCustomerWalletService(),
            new FakeStripePaymentLookup(),
            new FakeDoorDashDriveService(),
            Microsoft.Extensions.Logging.Abstractions.NullLogger<OrderService>.Instance);
    }

    public static CustomerCommerceService CreateCustomerCommerce(TestApplicationDbContext db, User customer)
    {
        var currentUser = new FakeCurrentUser(customer.Id, UserRole.Customer);
        var email = new FakeEmailSender();
        var orderService = CreateOrderService(db, customer);

        return new CustomerCommerceService(
            db,
            currentUser,
            email,
            Microsoft.Extensions.Logging.Abstractions.NullLogger<CustomerCommerceService>.Instance,
            orderService);
    }
}

internal sealed class FakeCurrentUser : ICurrentUser
{
    public FakeCurrentUser(Guid userId, UserRole role)
    {
        UserId = userId;
        Role = role;
    }

    public Guid UserId { get; }
    public UserRole Role { get; }
}

internal sealed class TestApplicationDbContext : DbContext, IApplicationDbContext
{
    public TestApplicationDbContext(DbContextOptions<TestApplicationDbContext> options) : base(options) { }

    public DbSet<User> Users => Set<User>();
    public DbSet<Store> Stores => Set<Store>();
    public DbSet<Product> Products => Set<Product>();
    public DbSet<InventoryItem> Inventory => Set<InventoryItem>();
    public DbSet<Notification> Notifications => Set<Notification>();
    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();
    public DbSet<PasswordResetToken> PasswordResetTokens => Set<PasswordResetToken>();
    public DbSet<RegistrationInvite> RegistrationInvites => Set<RegistrationInvite>();
    public DbSet<Cart> Carts => Set<Cart>();
    public DbSet<CartItem> CartItems => Set<CartItem>();
    public DbSet<CustomerGroup> CustomerGroups => Set<CustomerGroup>();
    public DbSet<CustomerGroupMember> CustomerGroupMembers => Set<CustomerGroupMember>();
    public DbSet<GroupOrder> GroupOrders => Set<GroupOrder>();
    public DbSet<GroupOrderItem> GroupOrderItems => Set<GroupOrderItem>();
    public DbSet<WishlistItem> WishlistItems => Set<WishlistItem>();
    public DbSet<ShoppingListItem> ShoppingListItems => Set<ShoppingListItem>();
    public DbSet<CustomerAddress> CustomerAddresses => Set<CustomerAddress>();
    public DbSet<CustomerDeviceToken> CustomerDeviceTokens => Set<CustomerDeviceToken>();
    public DbSet<StockWatch> StockWatches => Set<StockWatch>();
    public DbSet<ImperfectSaleWatch> ImperfectSaleWatches => Set<ImperfectSaleWatch>();
    public DbSet<EmailVerificationOtp> EmailVerificationOtps => Set<EmailVerificationOtp>();
    public DbSet<StoreEnquiry> StoreEnquiries => Set<StoreEnquiry>();
    public DbSet<OwnerJoinLead> OwnerJoinLeads => Set<OwnerJoinLead>();
    public DbSet<StoreSubscription> StoreSubscriptions => Set<StoreSubscription>();
    public DbSet<PickupVisit> PickupVisits => Set<PickupVisit>();
    public DbSet<PickupVisitItem> PickupVisitItems => Set<PickupVisitItem>();
    public DbSet<Order> Orders => Set<Order>();
    public DbSet<OrderItem> OrderItems => Set<OrderItem>();
    public DbSet<OrderStatusHistory> OrderStatusHistories => Set<OrderStatusHistory>();
    public DbSet<OrderReturnRequest> OrderReturnRequests => Set<OrderReturnRequest>();
    public DbSet<CustomerWallet> CustomerWallets => Set<CustomerWallet>();
    public DbSet<WalletLedgerEntry> WalletLedgerEntries => Set<WalletLedgerEntry>();
    public DbSet<StoreBanner> StoreBanners => Set<StoreBanner>();
    public DbSet<StoreBannerProduct> StoreBannerProducts => Set<StoreBannerProduct>();
    public DbSet<StoreBannerArchive> StoreBannerArchives => Set<StoreBannerArchive>();
    public DbSet<GeneratedAppPoster> GeneratedAppPosters => Set<GeneratedAppPoster>();
    public DbSet<SaleEvent> SaleEvents => Set<SaleEvent>();
    public DbSet<PosSyncLog> PosSyncLogs => Set<PosSyncLog>();
    public DbSet<PosApiCredential> PosApiCredentials => Set<PosApiCredential>();
    public DbSet<WooCommerceStoreConnection> WooCommerceStoreConnections => Set<WooCommerceStoreConnection>();
    public DbSet<OwnerTask> OwnerTasks => Set<OwnerTask>();
    public DbSet<StockReceipt> StockReceipts => Set<StockReceipt>();
    public DbSet<StoreSupplier> StoreSuppliers => Set<StoreSupplier>();
    public DbSet<SupplierProductCode> SupplierProductCodes => Set<SupplierProductCode>();
    public DbSet<PosterBackgroundCache> PosterBackgroundCaches => Set<PosterBackgroundCache>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        // InMemory provider cannot map NpgsqlTsVector.
        modelBuilder.Entity<Product>().Ignore(p => p.SearchVector);

        modelBuilder.Entity<Cart>().HasMany(c => c.Items).WithOne(i => i.Cart).HasForeignKey(i => i.CartId);
        modelBuilder.Entity<PickupVisit>().HasMany(v => v.Items).WithOne(i => i.PickupVisit).HasForeignKey(i => i.PickupVisitId);
        modelBuilder.Entity<Order>().HasMany(o => o.Items).WithOne(i => i.Order).HasForeignKey(i => i.OrderId);
        modelBuilder.Entity<Order>().HasMany(o => o.StatusHistory).WithOne(h => h.Order).HasForeignKey(h => h.OrderId);
        modelBuilder.Entity<OwnerTask>().HasOne(t => t.Store).WithMany().HasForeignKey(t => t.StoreId);
        modelBuilder.Entity<StoreBannerProduct>().HasKey(x => new { x.BannerId, x.ProductId });
        modelBuilder.Entity<StockReceipt>().Property(r => r.InventoryItemId).IsRequired(false);
        modelBuilder.Entity<CustomerGroup>().HasOne(g => g.Host).WithMany().HasForeignKey(g => g.HostUserId);
        modelBuilder.Entity<CustomerGroup>().HasMany(g => g.Members).WithOne(m => m.Group).HasForeignKey(m => m.GroupId);
        modelBuilder.Entity<CustomerGroup>().HasMany(g => g.Orders).WithOne(o => o.Group).HasForeignKey(o => o.GroupId);
        modelBuilder.Entity<CustomerGroupMember>().HasOne(m => m.User).WithMany().HasForeignKey(m => m.UserId);
        modelBuilder.Entity<GroupOrder>().HasOne(o => o.Store).WithMany().HasForeignKey(o => o.StoreId);
        modelBuilder.Entity<GroupOrder>().HasMany(o => o.Items).WithOne(i => i.GroupOrder).HasForeignKey(i => i.GroupOrderId);
        modelBuilder.Entity<GroupOrderItem>().HasOne(i => i.Product).WithMany().HasForeignKey(i => i.ProductId);
        modelBuilder.Entity<GroupOrderItem>().HasOne(i => i.AddedBy).WithMany().HasForeignKey(i => i.AddedByUserId);

        base.OnModelCreating(modelBuilder);
    }
}

internal static class TestDbFactory
{
    public static TestApplicationDbContext Create()
    {
        var options = new DbContextOptionsBuilder<TestApplicationDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString("N"))
            .Options;

        return new TestApplicationDbContext(options);
    }
}
