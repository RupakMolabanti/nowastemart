using Microsoft.EntityFrameworkCore;
using Supermarket.Domain.Entities;

namespace Supermarket.Application.Common.Interfaces;

public interface IApplicationDbContext
{
    DbSet<User> Users { get; }
    DbSet<Store> Stores { get; }
    DbSet<Product> Products { get; }
    DbSet<InventoryItem> Inventory { get; }
    DbSet<Notification> Notifications { get; }
    DbSet<RefreshToken> RefreshTokens { get; }
    DbSet<PasswordResetToken> PasswordResetTokens { get; }
    DbSet<RegistrationInvite> RegistrationInvites { get; }
    DbSet<EmailVerificationOtp> EmailVerificationOtps { get; }

    DbSet<Cart> Carts { get; }
    DbSet<CartItem> CartItems { get; }
    DbSet<CustomerGroup> CustomerGroups { get; }
    DbSet<CustomerGroupMember> CustomerGroupMembers { get; }
    DbSet<GroupOrder> GroupOrders { get; }
    DbSet<GroupOrderItem> GroupOrderItems { get; }
    DbSet<WishlistItem> WishlistItems { get; }
    DbSet<ShoppingListItem> ShoppingListItems { get; }
    DbSet<CustomerAddress> CustomerAddresses { get; }
    DbSet<CustomerDeviceToken> CustomerDeviceTokens { get; }
    DbSet<StockWatch> StockWatches { get; }
    DbSet<ImperfectSaleWatch> ImperfectSaleWatches { get; }
    DbSet<StoreEnquiry> StoreEnquiries { get; }
    DbSet<OwnerJoinLead> OwnerJoinLeads { get; }
    DbSet<StoreSubscription> StoreSubscriptions { get; }

    DbSet<PickupVisit> PickupVisits { get; }
    DbSet<PickupVisitItem> PickupVisitItems { get; }

    DbSet<Order> Orders { get; }
    DbSet<OrderItem> OrderItems { get; }
    DbSet<OrderStatusHistory> OrderStatusHistories { get; }
    DbSet<OrderReturnRequest> OrderReturnRequests { get; }

    DbSet<CustomerWallet> CustomerWallets { get; }
    DbSet<WalletLedgerEntry> WalletLedgerEntries { get; }
    DbSet<StoreBanner> StoreBanners { get; }
    DbSet<StoreBannerProduct> StoreBannerProducts { get; }
    DbSet<StoreBannerArchive> StoreBannerArchives { get; }
    DbSet<GeneratedAppPoster> GeneratedAppPosters { get; }

    DbSet<SaleEvent> SaleEvents { get; }
    DbSet<PosSyncLog> PosSyncLogs { get; }
    DbSet<PosApiCredential> PosApiCredentials { get; }
    DbSet<WooCommerceStoreConnection> WooCommerceStoreConnections { get; }
    DbSet<OwnerTask> OwnerTasks { get; }
    DbSet<StockReceipt> StockReceipts { get; }
    DbSet<PosterBackgroundCache> PosterBackgroundCaches { get; }
    DbSet<StoreSupplier> StoreSuppliers { get; }
    DbSet<SupplierProductCode> SupplierProductCodes { get; }

    Task<int> SaveChangesAsync(CancellationToken cancellationToken = default);
}
