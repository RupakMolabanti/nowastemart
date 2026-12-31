using Microsoft.EntityFrameworkCore;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Domain.Entities;

namespace Supermarket.Infrastructure.Persistence;

public sealed class ApplicationDbContext : DbContext, IApplicationDbContext
{
    public ApplicationDbContext(DbContextOptions<ApplicationDbContext> options) : base(options) { }

    public DbSet<User> Users => Set<User>();
    public DbSet<Store> Stores => Set<Store>();
    public DbSet<Product> Products => Set<Product>();
    public DbSet<InventoryItem> Inventory => Set<InventoryItem>();
    public DbSet<Notification> Notifications => Set<Notification>();
    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();
    public DbSet<PasswordResetToken> PasswordResetTokens => Set<PasswordResetToken>();
    public DbSet<RegistrationInvite> RegistrationInvites => Set<RegistrationInvite>();
    public DbSet<EmailVerificationOtp> EmailVerificationOtps => Set<EmailVerificationOtp>();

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
    public DbSet<PosterBackgroundCache> PosterBackgroundCaches => Set<PosterBackgroundCache>();
    public DbSet<StoreSupplier> StoreSuppliers => Set<StoreSupplier>();
    public DbSet<SupplierProductCode> SupplierProductCodes => Set<SupplierProductCode>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(ApplicationDbContext).Assembly);
        base.OnModelCreating(modelBuilder);
    }
}
