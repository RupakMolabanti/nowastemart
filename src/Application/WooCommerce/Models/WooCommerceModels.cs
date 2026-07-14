namespace Supermarket.Application.WooCommerce.Models;

public sealed record WooCommerceConnectRequest(
    Guid StoreId,
    string SiteUrl,
    string ConsumerKey,
    string ConsumerSecret,
    string? ExpiryMetaKey = null);

public sealed record WooCommerceConnectionDto(
    Guid StoreId,
    string SiteUrl,
    bool IsActive,
    DateTime? LastCatalogSyncUtc,
    int LastProductsSynced,
    string? LastSyncError,
    DateTime? LastOrderSyncUtc,
    int LastOrdersSynced,
    int LastSalesImported,
    string? LastOrderSyncError,
    DateTime? SyncPausedUntilUtc);

public sealed record WooCommerceOrderSyncResult(
    Guid StoreId,
    int OrdersProcessed,
    int SalesImported,
    int SkippedLineItems,
    int AlreadyImported,
    IReadOnlyList<string> Errors);

public sealed record WooCommerceCatalogSyncResult(
    Guid StoreId,
    int ProductsCreated,
    int ProductsUpdated,
    int InventoryUpdated,
    int Skipped,
    int SalesInferredFromStock,
    int ProductsWithStock,
    IReadOnlyList<string> Errors);

public sealed record WooCommerceTestResult(bool Success, string Message);

public sealed record WooCommerceProductImagePushResult(
    bool Attempted,
    bool Updated,
    string Message);
