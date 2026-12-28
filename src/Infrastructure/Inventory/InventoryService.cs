using ClosedXML.Excel;
using CsvHelper;
using FluentValidation;
using Microsoft.EntityFrameworkCore;
using System.Globalization;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Logging;
using Supermarket.Application.Analytics;
using Supermarket.Application.Auth.Interfaces;
using Supermarket.Application.Common;
using Supermarket.Application.Comms.Interfaces;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Application.Customer.Interfaces;
using Supermarket.Application.Inventory;
using Supermarket.Application.Inventory.Interfaces;
using Supermarket.Application.Inventory.Models;
using Supermarket.Application.Inventory.Validation;
using Supermarket.Application.WooCommerce.Interfaces;
using Supermarket.Domain.Entities;
using Supermarket.Domain.Enums;

namespace Supermarket.Infrastructure.Inventory;

public sealed class InventoryService : IInventoryService
{
    private readonly IApplicationDbContext _db;
    private readonly IStoreScopeService _storeScope;
    private readonly ICurrentUser _currentUser;
    private readonly IValidator<SetExpiryBySkuRequest> _setExpiryValidator;
    private readonly IValidator<SetExpiryByBarcodeRequest> _setExpiryByBarcodeValidator;
    private readonly IValidator<ReceiveStockByBarcodeRequest> _receiveStockValidator;
    private readonly IValidator<ReceiveStockBatchRequest> _receiveStockBatchValidator;
    private readonly IOwnerProductCatalogService _catalog;
    private readonly IWooCommerceIntegrationService _wooCommerce;
    private readonly IProductImageAutoFillService _productImageAutoFill;
    private readonly IEmailSender _emailSender;
    private readonly IStockWatchService _stockWatches;
    private readonly IImperfectSaleWatchService _imperfectSaleWatches;
    private readonly ILogger<InventoryService> _logger;
    private readonly IMemoryCache? _cache;

    private static readonly TimeSpan OverviewInsightsCacheTtl = TimeSpan.FromMinutes(5);

    public InventoryService(
        IApplicationDbContext db,
        IStoreScopeService storeScope,
        ICurrentUser currentUser,
        IValidator<SetExpiryBySkuRequest> setExpiryValidator,
        IValidator<SetExpiryByBarcodeRequest> setExpiryByBarcodeValidator,
        IValidator<ReceiveStockByBarcodeRequest> receiveStockValidator,
        IValidator<ReceiveStockBatchRequest> receiveStockBatchValidator,
        IOwnerProductCatalogService catalog,
        IWooCommerceIntegrationService wooCommerce,
        IProductImageAutoFillService productImageAutoFill,
        IEmailSender emailSender,
        IStockWatchService stockWatches,
        IImperfectSaleWatchService imperfectSaleWatches,
        ILogger<InventoryService> logger,
        IMemoryCache? cache = null)
    {
        _cache = cache;
        _db = db;
        _storeScope = storeScope;
        _currentUser = currentUser;
        _setExpiryValidator = setExpiryValidator;
        _setExpiryByBarcodeValidator = setExpiryByBarcodeValidator;
        _receiveStockValidator = receiveStockValidator;
        _receiveStockBatchValidator = receiveStockBatchValidator;
        _catalog = catalog;
        _wooCommerce = wooCommerce;
        _productImageAutoFill = productImageAutoFill;
        _emailSender = emailSender;
        _stockWatches = stockWatches;
        _imperfectSaleWatches = imperfectSaleWatches;
        _logger = logger;
    }

    public async Task<InventoryUploadResult> UploadAsync(Stream fileStream, string fileName, CancellationToken cancellationToken = default)
    {
        var rows = await ParseRowsAsync(fileStream, fileName, cancellationToken);
        var created = 0;
        var updated = 0;
        var failed = 0;
        var errors = new List<string>();

        // Owner must only upload rows for products in stores he owns.
        List<Guid>? accessibleStoreIds = _storeScope.CanAccessAllStores
            ? null
            : (await _storeScope.GetAccessibleStoreIdsAsync(cancellationToken)).ToList();

        foreach (var row in rows)
        {
            var product = _storeScope.CanAccessAllStores
                ? await _db.Products.FirstOrDefaultAsync(p => p.Id == row.ProductId, cancellationToken)
                : await _db.Products.FirstOrDefaultAsync(
                    p => p.Id == row.ProductId && accessibleStoreIds!.Contains(p.StoreId),
                    cancellationToken);

            if (product is null)
            {
                failed++;
                errors.Add($"Product not found in your stores: {row.ProductId}");
                continue;
            }

            var existing = await _db.Inventory.FirstOrDefaultAsync(
                i => i.ProductId == row.ProductId && i.ExpiryDate == row.ExpiryDate && i.LotNumber == row.LotNumber,
                cancellationToken);

            if (existing is null)
            {
                // App deals are set only via Deals (set-deal); expiry upload does not create discounts.
                _db.Inventory.Add(new InventoryItem
                {
                    ProductId = row.ProductId,
                    Quantity = row.Quantity,
                    ReservedQuantity = 0,
                    ExpiryDate = row.ExpiryDate,
                    LotNumber = row.LotNumber,
                    DiscountPercent = 0m,
                    DiscountedUnitPrice = product.UnitPrice,
                    IsManualExpiryOverride = true,
                    NeedsOwnerExpiry = false
                });
                created++;
            }
            else
            {
                existing.Quantity += row.Quantity;
                existing.ExpiryDate = row.ExpiryDate;
                existing.IsManualExpiryOverride = true;
                existing.NeedsOwnerExpiry = false;
                updated++;
            }
        }

        await _db.SaveChangesAsync(cancellationToken);
        return new InventoryUploadResult(created, updated, failed, errors);
    }

    public Task<int> ApplyDiscountsAsync(CancellationToken cancellationToken = default)
    {
        // App deals are published only from the manager Deals tab (set-deal).
        // Expiry-based auto-discounts are no longer applied.
        cancellationToken.ThrowIfCancellationRequested();
        return Task.FromResult(0);
    }

    public async Task<OwnerInventoryAlertResult> ProcessOwnerInventoryAlertsAsync(
        List<Guid>? storeIds = null,
        CancellationToken cancellationToken = default)
    {
        var resolved = await ResolveStaleOwnerAlertsAsync(storeIds, cancellationToken);
        var expiry = await BuildExpiryNotificationsAsync(storeIds, cancellationToken);
        var lowStock = await BuildLowStockNotificationsAsync(storeIds, cancellationToken);
        var shelfVacancy = await BuildShelfVacancyNotificationsAsync(storeIds, cancellationToken);
        await SaveOwnerNotificationsAsync([.. expiry, .. lowStock, .. shelfVacancy], cancellationToken);
        await SendOwnerAnalyticsDigestAsync(storeIds, cancellationToken);
        return new OwnerInventoryAlertResult(expiry.Count, lowStock.Count, shelfVacancy.Count, resolved);
    }

    private static readonly NotificationType[] InventoryAlertTypes =
    [
        NotificationType.ExpiryAlert,
        NotificationType.LowStock,
        NotificationType.SlowMovingStock,
        NotificationType.ShelfVacancyRisk
    ];

    /// <summary>
    /// Marks unread inventory alerts as read when a newer alert covers the same item,
    /// or the condition behind it no longer holds (lot gone or expired, product restocked, shelf day passed).
    /// </summary>
    private async Task<int> ResolveStaleOwnerAlertsAsync(List<Guid>? storeIds, CancellationToken cancellationToken)
    {
        var alertsQuery = _db.Notifications.AsNoTracking()
            .Where(n => !n.IsRead && InventoryAlertTypes.Contains(n.Type));

        if (storeIds is not null)
        {
            var ownerIds = await _db.Stores.AsNoTracking()
                .Where(s => storeIds.Contains(s.Id))
                .Select(s => s.OwnerId)
                .Distinct()
                .ToListAsync(cancellationToken);
            if (ownerIds.Count == 0)
                return 0;
            alertsQuery = alertsQuery.Where(n => ownerIds.Contains(n.UserId));
        }

        var alerts = await alertsQuery
            .Select(n => new { n.Id, n.UserId, n.Type, n.Message, n.CreatedAtUtc })
            .ToListAsync(cancellationToken);
        if (alerts.Count == 0)
            return 0;

        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        var stale = new HashSet<Guid>();

        foreach (var group in alerts
                     .Select(a => new { Alert = a, Key = OwnerInventoryAlertRules.AlertKey(a.Message) })
                     .Where(x => x.Key is not null && x.Alert.Type != NotificationType.ShelfVacancyRisk)
                     .GroupBy(x => (x.Alert.UserId, x.Alert.Type, x.Key)))
        {
            foreach (var older in group.OrderByDescending(x => x.Alert.CreatedAtUtc).Skip(1))
                stale.Add(older.Alert.Id);
        }

        var expiryAlerts = new List<(Guid AlertId, Guid ItemId)>();
        var productAlerts = new List<(Guid AlertId, NotificationType Type, Guid ProductId)>();
        foreach (var alert in alerts)
        {
            if (stale.Contains(alert.Id))
                continue;

            if (alert.Type == NotificationType.ShelfVacancyRisk)
            {
                var day = OwnerInventoryAlertRules.TaggedDate(alert.Message) ?? DateOnly.FromDateTime(alert.CreatedAtUtc);
                if (day < today)
                    stale.Add(alert.Id);
                continue;
            }

            if (!OwnerInventoryAlertRules.TryGetTaggedId(alert.Message, out var kind, out var id))
                continue;

            if (alert.Type == NotificationType.ExpiryAlert && kind == "inventory")
                expiryAlerts.Add((alert.Id, id));
            else if (kind == "product")
                productAlerts.Add((alert.Id, alert.Type, id));
        }

        if (expiryAlerts.Count > 0)
        {
            var live = new HashSet<Guid>();
            foreach (var chunk in expiryAlerts.Select(x => x.ItemId).Distinct().Chunk(2000))
            {
                var ids = await _db.Inventory.AsNoTracking()
                    .Where(i => chunk.Contains(i.Id) && i.Quantity > i.ReservedQuantity && i.ExpiryDate >= today)
                    .Select(i => i.Id)
                    .ToListAsync(cancellationToken);
                live.UnionWith(ids);
            }

            foreach (var (alertId, itemId) in expiryAlerts)
            {
                if (!live.Contains(itemId))
                    stale.Add(alertId);
            }
        }

        if (productAlerts.Count > 0)
        {
            var available = new Dictionary<Guid, int>();
            foreach (var chunk in productAlerts.Select(x => x.ProductId).Distinct().Chunk(2000))
            {
                var rows = await _db.Inventory.AsNoTracking()
                    .Where(i => chunk.Contains(i.ProductId))
                    .GroupBy(i => i.ProductId)
                    .Select(g => new { ProductId = g.Key, Available = g.Sum(i => i.Quantity - i.ReservedQuantity) })
                    .ToListAsync(cancellationToken);
                foreach (var row in rows)
                    available[row.ProductId] = row.Available;
            }

            foreach (var (alertId, type, productId) in productAlerts)
            {
                if (!available.TryGetValue(productId, out var qty))
                {
                    stale.Add(alertId);
                    continue;
                }

                var noLongerApplies = type == NotificationType.LowStock
                    ? qty > OwnerInventoryAlertRules.LowStockThreshold
                    : qty <= 0;
                if (noLongerApplies)
                    stale.Add(alertId);
            }
        }

        if (stale.Count == 0)
            return 0;

        var now = DateTime.UtcNow;
        foreach (var chunk in stale.Chunk(1000))
        {
            var rows = await _db.Notifications
                .Where(n => chunk.Contains(n.Id))
                .ToListAsync(cancellationToken);
            foreach (var row in rows)
            {
                row.IsRead = true;
                row.ReadAtUtc = now;
            }

            await _db.SaveChangesAsync(cancellationToken);
        }

        return stale.Count;
    }

    /// <summary>Owner + item keys that should not get a new alert: any unread alert, or any alert created since <paramref name="since"/>.</summary>
    private async Task<HashSet<(Guid UserId, string Key)>> LoadBlockingAlertKeysAsync(
        NotificationType type,
        DateTime since,
        CancellationToken cancellationToken)
    {
        var rows = await _db.Notifications.AsNoTracking()
            .Where(n => n.Type == type && (!n.IsRead || n.CreatedAtUtc >= since))
            .Select(n => new { n.UserId, n.Message })
            .ToListAsync(cancellationToken);

        var keys = new HashSet<(Guid UserId, string Key)>();
        foreach (var row in rows)
        {
            var key = OwnerInventoryAlertRules.AlertKey(row.Message);
            if (key is not null)
                keys.Add((row.UserId, key));
        }

        return keys;
    }

    public async Task<int> CreateExpiryAlertsAsync(List<Guid>? storeIds = null, CancellationToken cancellationToken = default)
    {
        var notifications = await BuildExpiryNotificationsAsync(storeIds, cancellationToken);
        return await SaveOwnerNotificationsAsync(notifications, cancellationToken);
    }

    public async Task<int> CreateLowStockAlertsAsync(List<Guid>? storeIds = null, CancellationToken cancellationToken = default)
    {
        var notifications = await BuildLowStockNotificationsAsync(storeIds, cancellationToken);
        return await SaveOwnerNotificationsAsync(notifications, cancellationToken);
    }

    private async Task<List<Notification>> BuildExpiryNotificationsAsync(List<Guid>? storeIds, CancellationToken cancellationToken)
    {
        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        var warningThrough = today.AddDays(OwnerInventoryAlertRules.ExpiryWarningDays);

        var query = _db.Inventory
            .Include(i => i.Product)
            .ThenInclude(p => p.Store)
            .Where(i =>
                !i.NeedsOwnerExpiry &&
                i.ExpiryDate >= today &&
                i.ExpiryDate <= warningThrough &&
                i.Quantity > i.ReservedQuantity);

        if (storeIds is not null)
            query = query.Where(i => storeIds.Contains(i.Product.StoreId));

        var expiring = await query.ToListAsync(cancellationToken);
        if (expiring.Count == 0)
            return [];

        var blocking = await LoadBlockingAlertKeysAsync(
            NotificationType.ExpiryAlert,
            DateTime.UtcNow.AddDays(-OwnerInventoryAlertRules.AlertDedupeDays),
            cancellationToken);

        var notifications = new List<Notification>();
        foreach (var item in expiring)
        {
            var ownerId = item.Product.Store.OwnerId;
            if (!blocking.Add((ownerId, OwnerInventoryAlertRules.InventoryKey(item.Id))))
                continue;

            notifications.Add(new Notification
            {
                UserId = ownerId,
                Title = "Expiry alert",
                Message = OwnerInventoryAlertRules.BuildExpiryMessage(item.Id, item.Product.Name, item.ExpiryDate),
                Type = NotificationType.ExpiryAlert,
                IsRead = false
            });
        }

        return notifications;
    }

    private async Task<List<Notification>> BuildLowStockNotificationsAsync(List<Guid>? storeIds, CancellationToken cancellationToken)
    {
        var query = _db.Inventory
            .AsNoTracking()
            .Include(i => i.Product)
            .ThenInclude(p => p.Store)
            .Where(i => i.Quantity > i.ReservedQuantity);

        if (storeIds is not null)
            query = query.Where(i => storeIds.Contains(i.Product.StoreId));

        var inventory = await query.ToListAsync(cancellationToken);
        if (inventory.Count == 0)
            return [];

        var lowStockByProduct = inventory
            .GroupBy(i => i.ProductId)
            .Select(g => new
            {
                ProductId = g.Key,
                Product = g.First().Product,
                Available = g.Sum(x => x.Quantity - x.ReservedQuantity)
            })
            .Where(x =>
                x.Available > 0 &&
                x.Available <= OwnerInventoryAlertRules.LowStockThreshold)
            .ToList();

        if (lowStockByProduct.Count == 0)
            return [];

        var blocking = await LoadBlockingAlertKeysAsync(
            NotificationType.LowStock,
            DateTime.UtcNow.AddDays(-OwnerInventoryAlertRules.AlertDedupeDays),
            cancellationToken);

        var notifications = new List<Notification>();
        foreach (var item in lowStockByProduct)
        {
            var ownerId = item.Product.Store.OwnerId;
            if (!blocking.Add((ownerId, OwnerInventoryAlertRules.ProductKey(item.ProductId))))
                continue;

            notifications.Add(new Notification
            {
                UserId = ownerId,
                Title = "Low stock alert",
                Message = OwnerInventoryAlertRules.BuildLowStockMessage(
                    item.ProductId,
                    item.Product.Name,
                    item.Available),
                Type = NotificationType.LowStock,
                IsRead = false
            });
        }

        return notifications;
    }

    private async Task<int> SaveOwnerNotificationsAsync(
        List<Notification> notifications,
        CancellationToken cancellationToken)
    {
        if (notifications.Count == 0)
            return 0;

        var now = DateTime.UtcNow;
        foreach (var notification in notifications)
            notification.CreatedAtUtc = now;

        _db.Notifications.AddRange(notifications);
        await _db.SaveChangesAsync(cancellationToken);
        return notifications.Count;
    }

    private async Task SendOwnerAnalyticsDigestAsync(
        List<Guid>? storeIds,
        CancellationToken cancellationToken)
    {
        var lines = await BuildAnalyticsDigestLinesAsync(storeIds, cancellationToken);
        if (lines.Count == 0)
            return;

        var ownerIds = lines.Select(l => l.OwnerId).Distinct().ToList();
        var ownerEmails = await _db.Users.AsNoTracking()
            .Where(u => ownerIds.Contains(u.Id) && u.IsActive)
            .Select(u => new { u.Id, u.Email })
            .ToDictionaryAsync(u => u.Id, u => u.Email, cancellationToken);

        var period = OwnerAnalyticsDigest.PeriodLabel(AustraliaEasternTime.NowLocal());

        foreach (var ownerGroup in lines.GroupBy(l => l.OwnerId))
        {
            if (!ownerEmails.TryGetValue(ownerGroup.Key, out var email) || string.IsNullOrWhiteSpace(email))
                continue;

            var digestLines = ownerGroup
                .Select(l => new OwnerAnalyticsDigest.Line(
                    l.ProductId,
                    l.ProductName,
                    l.SupplierName,
                    l.Kind,
                    l.Detail))
                .ToList();

            var subject = OwnerAnalyticsDigest.BuildSubject(period, digestLines.Count);
            var body = OwnerAnalyticsDigest.BuildBody(period, digestLines);

            try
            {
                await _emailSender.SendAsync(email, subject, body, cancellationToken);
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Owner analytics digest email failed for {Email}", email);
            }
        }
    }

    private sealed record DigestSourceLine(
        Guid OwnerId,
        Guid ProductId,
        string ProductName,
        string SupplierName,
        string Kind,
        string Detail);

    private async Task<List<DigestSourceLine>> BuildAnalyticsDigestLinesAsync(
        List<Guid>? storeIds,
        CancellationToken cancellationToken)
    {
        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        var warningThrough = today.AddDays(OwnerInventoryAlertRules.ExpiryWarningDays);
        var todayStart = today.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);

        var inventoryQuery = _db.Inventory
            .AsNoTracking()
            .Include(i => i.Product)
            .ThenInclude(p => p.Store)
            .Where(i => i.Quantity > i.ReservedQuantity);

        if (storeIds is not null)
            inventoryQuery = inventoryQuery.Where(i => storeIds.Contains(i.Product.StoreId));

        var inventory = await inventoryQuery.ToListAsync(cancellationToken);

        var targetStoreIds = storeIds
            ?? inventory.Select(i => i.Product.StoreId).Distinct().ToList();

        if (targetStoreIds.Count == 0)
        {
            targetStoreIds = await _db.Stores.AsNoTracking()
                .Where(s => s.IsActive)
                .Select(s => s.Id)
                .ToListAsync(cancellationToken);
        }

        var hotSales = targetStoreIds.Count == 0
            ? []
            : await _db.SaleEvents.AsNoTracking()
                .Where(s => targetStoreIds.Contains(s.StoreId)
                    && s.ProductId != null
                    && s.SoldAtUtc >= todayStart)
                .GroupBy(s => s.ProductId!.Value)
                .Select(g => new { ProductId = g.Key, Qty = g.Sum(x => x.Quantity) })
                .Where(x => x.Qty > HighVelocitySaleAnalyzer.DailyUnitsThreshold)
                .ToListAsync(cancellationToken);

        var productIds = inventory.Select(i => i.ProductId)
            .Concat(hotSales.Select(x => x.ProductId))
            .Distinct()
            .ToList();

        var productLookup = inventory
            .GroupBy(i => i.ProductId)
            .ToDictionary(
                g => g.Key,
                g => (OwnerId: g.First().Product.Store.OwnerId, Name: g.First().Product.Name));

        var missingHotIds = hotSales.Select(x => x.ProductId).Where(id => !productLookup.ContainsKey(id)).ToList();
        if (missingHotIds.Count > 0)
        {
            var missingProducts = await _db.Products.AsNoTracking()
                .Include(p => p.Store)
                .Where(p => missingHotIds.Contains(p.Id))
                .Select(p => new { p.Id, p.Name, OwnerId = p.Store.OwnerId })
                .ToListAsync(cancellationToken);

            foreach (var product in missingProducts)
                productLookup[product.Id] = (product.OwnerId, product.Name);
        }

        var supplierByProduct = await LoadLatestSupplierByProductAsync(productIds, cancellationToken);
        var lines = new List<DigestSourceLine>();

        foreach (var item in inventory.Where(i =>
                     !i.NeedsOwnerExpiry &&
                     i.ExpiryDate >= today &&
                     i.ExpiryDate <= warningThrough))
        {
            lines.Add(new DigestSourceLine(
                item.Product.Store.OwnerId,
                item.ProductId,
                item.Product.Name,
                supplierByProduct.GetValueOrDefault(item.ProductId, OwnerAnalyticsDigest.NoSupplierLabel),
                "Expiry",
                $"expires {item.ExpiryDate:yyyy-MM-dd}"));
        }

        var lowStockItems = inventory
            .GroupBy(i => i.ProductId)
            .Select(g => new
            {
                ProductId = g.Key,
                Product = g.First().Product,
                StoreId = g.First().Product.StoreId,
                Available = g.Sum(x => x.Quantity - x.ReservedQuantity)
            })
            .Where(x =>
                x.Available > 0 &&
                x.Available <= OwnerInventoryAlertRules.LowStockThreshold)
            .ToList();

        var lowStockSuggestions = await LoadLowStockRestockSuggestionsAsync(lowStockItems
            .Select(x => (x.ProductId, x.StoreId, x.Product.Name, x.Available))
            .ToList(), cancellationToken);
        var lowStockById = lowStockSuggestions.ToDictionary(s => s.ProductId);

        foreach (var item in lowStockItems)
        {
            var detail = lowStockById.TryGetValue(item.ProductId, out var suggestion)
                ? suggestion.EmailDetail
                : (item.Available == 1 ? "1 unit left" : $"{item.Available} unit(s) left");

            lines.Add(new DigestSourceLine(
                item.Product.Store.OwnerId,
                item.ProductId,
                item.Product.Name,
                supplierByProduct.GetValueOrDefault(item.ProductId, OwnerAnalyticsDigest.NoSupplierLabel),
                "Low stock",
                detail));
        }

        foreach (var sale in hotSales)
        {
            if (!productLookup.TryGetValue(sale.ProductId, out var product))
                continue;

            lines.Add(new DigestSourceLine(
                product.OwnerId,
                sale.ProductId,
                product.Name,
                supplierByProduct.GetValueOrDefault(sale.ProductId, OwnerAnalyticsDigest.NoSupplierLabel),
                "Shelf vacancy",
                $"{sale.Qty} sold today — shelf likely vacant"));
        }

        return lines;
    }

    private async Task<List<LowStockRestockSuggestionHelper.Suggestion>> LoadLowStockRestockSuggestionsAsync(
        IReadOnlyList<(Guid ProductId, Guid StoreId, string Name, int Available)> lowStockItems,
        CancellationToken cancellationToken)
    {
        var results = new List<LowStockRestockSuggestionHelper.Suggestion>();
        if (lowStockItems.Count == 0)
            return results;

        var storeIds = lowStockItems.Select(x => x.StoreId).Distinct().ToList();
        const int maxMatchesPerSearch = 20;

        var catalog = await _db.Products.AsNoTracking()
            .Where(p => storeIds.Contains(p.StoreId) && p.IsActive)
            .Select(p => new
            {
                p.Id,
                p.StoreId,
                p.Name,
                p.Sku,
                p.StockCode,
                p.Barcode,
                p.Category,
                StockOnHand = p.InventoryItems.Sum(i => i.Quantity - i.ReservedQuantity)
            })
            .ToListAsync(cancellationToken);

        var catalogByStore = catalog.GroupBy(p => p.StoreId).ToDictionary(g => g.Key, g => g.ToList());

        var catalogIds = catalog.Select(p => p.Id).ToList();
        var receipts = catalogIds.Count == 0
            ? new List<StockReceipt>()
            : await _db.StockReceipts.AsNoTracking()
                .Where(r => storeIds.Contains(r.StoreId)
                            && catalogIds.Contains(r.ProductId)
                            && r.SupplierName != null
                            && r.SupplierName != "")
                .ToListAsync(cancellationToken);

        var receiptsByStore = receipts
            .GroupBy(r => r.StoreId)
            .ToDictionary(g => g.Key, g => g.ToList());

        foreach (var item in lowStockItems)
        {
            var search = LowStockRestockSuggestionHelper.DeriveCompareSearch(item.Name);
            if (string.IsNullOrWhiteSpace(search)
                || !catalogByStore.TryGetValue(item.StoreId, out var storeCatalog))
            {
                results.Add(LowStockRestockSuggestionHelper.BuildSuggestion(
                    item.ProductId, item.Name, item.Available, null));
                continue;
            }

            var term = search.ToLowerInvariant();
            var matches = storeCatalog
                .Where(p =>
                    p.Id == item.ProductId
                    || p.Name.ToLower().Contains(term)
                    || (p.Sku != null && p.Sku.ToLower().Contains(term))
                    || (p.StockCode != null && p.StockCode.ToLower().Contains(term))
                    || (p.Barcode != null && p.Barcode.ToLower().Contains(term))
                    || p.Category.ToLower().Contains(term))
                .OrderBy(p => p.Name)
                .Take(maxMatchesPerSearch)
                .Select(p => new ProductSupplierCompareHelper.ProductInput(
                    p.Id, p.Name, p.Sku, p.StockCode, p.Barcode, p.StockOnHand))
                .ToList();

            if (matches.All(m => m.ProductId != item.ProductId))
            {
                var self = storeCatalog.FirstOrDefault(p => p.Id == item.ProductId);
                if (self is not null)
                {
                    matches.Insert(0, new ProductSupplierCompareHelper.ProductInput(
                        self.Id, self.Name, self.Sku, self.StockCode, self.Barcode, self.StockOnHand));
                }
            }

            var storeReceipts = receiptsByStore.GetValueOrDefault(item.StoreId) ?? [];
            var compare = ProductSupplierCompareHelper.Resolve(search, matches, storeReceipts);
            results.Add(LowStockRestockSuggestionHelper.BuildSuggestion(
                item.ProductId, item.Name, item.Available, compare));
        }

        return results
            .OrderBy(s => s.AvailableQty)
            .ThenBy(s => s.ProductName, StringComparer.OrdinalIgnoreCase)
            .ToList();
    }

    private async Task<Dictionary<Guid, string>> LoadLatestSupplierByProductAsync(
        List<Guid> productIds,
        CancellationToken cancellationToken)
    {
        if (productIds.Count == 0)
            return new Dictionary<Guid, string>();

        var receipts = await _db.StockReceipts.AsNoTracking()
            .Where(r => productIds.Contains(r.ProductId))
            .OrderByDescending(r => r.ReceivedAtUtc)
            .Select(r => new { r.ProductId, r.SupplierName })
            .ToListAsync(cancellationToken);

        var map = new Dictionary<Guid, string>();
        foreach (var receipt in receipts)
        {
            if (map.ContainsKey(receipt.ProductId))
                continue;
            var name = string.IsNullOrWhiteSpace(receipt.SupplierName)
                ? OwnerAnalyticsDigest.NoSupplierLabel
                : receipt.SupplierName.Trim();
            map[receipt.ProductId] = name;
        }

        return map;
    }

    public Task OverrideDiscountAsync(DiscountOverrideRequest request, CancellationToken cancellationToken = default)
    {
        cancellationToken.ThrowIfCancellationRequested();
        _ = request;
        throw new InvalidOperationException(
            "App deals can only be set from the Deals tab (discount % or selling price).");
    }

    public async Task<SetProductDealResult> SetProductDealAsync(
        SetProductDealRequest request,
        CancellationToken cancellationToken = default)
    {
        List<Guid>? accessibleStoreIds = _storeScope.CanAccessAllStores
            ? null
            : (await _storeScope.GetAccessibleStoreIdsAsync(cancellationToken)).ToList();

        var productQuery = _db.Products.AsQueryable();
        if (accessibleStoreIds is not null)
            productQuery = productQuery.Where(p => accessibleStoreIds.Contains(p.StoreId));

        var product = await productQuery
            .FirstOrDefaultAsync(p => p.Id == request.ProductId && p.IsActive, cancellationToken)
            ?? throw new InvalidOperationException("Product not found.");

        if (product.UnitPrice <= 0)
            throw new InvalidOperationException("Product needs a unit price before you can set a deal.");

        decimal discountPercent;
        decimal salePrice;

        if (request.SalePrice is decimal explicitSale)
        {
            if (explicitSale < 0)
                throw new InvalidOperationException("Sale price cannot be negative.");
            if (explicitSale > product.UnitPrice)
                throw new InvalidOperationException("Sale price cannot be higher than the regular price.");

            salePrice = Math.Round(explicitSale, 2, MidpointRounding.AwayFromZero);
            if (salePrice >= product.UnitPrice)
            {
                discountPercent = 0m;
                salePrice = product.UnitPrice;
            }
            else
            {
                var origCents = (long)Math.Round(product.UnitPrice * 100m, MidpointRounding.AwayFromZero);
                var saleCents = (long)Math.Round(salePrice * 100m, MidpointRounding.AwayFromZero);
                var exactHundredths = ((origCents - saleCents) * 10000m) / origCents;
                discountPercent = Math.Round(exactHundredths / 100m, 2, MidpointRounding.AwayFromZero);
                discountPercent = Math.Clamp(discountPercent, 0m, 95m);
                salePrice = Math.Round(product.UnitPrice * (1m - (discountPercent / 100m)), 2, MidpointRounding.AwayFromZero);
            }
        }
        else if (request.DiscountPercent is decimal explicitDiscount)
        {
            if (explicitDiscount < 0 || explicitDiscount > 95)
                throw new InvalidOperationException("Discount must be between 0 and 95.");

            discountPercent = Math.Round(explicitDiscount, 2, MidpointRounding.AwayFromZero);
            salePrice = Math.Round(product.UnitPrice * (1m - (discountPercent / 100m)), 2, MidpointRounding.AwayFromZero);
        }
        else
        {
            throw new InvalidOperationException("Enter a discount percent or a sale price.");
        }

        var lots = await _db.Inventory
            .Where(i => i.ProductId == product.Id)
            .ToListAsync(cancellationToken);

        if (lots.Count == 0)
        {
            lots.Add(new InventoryItem
            {
                ProductId = product.Id,
                Quantity = 0,
                ReservedQuantity = 0,
                ExpiryDate = DateOnly.FromDateTime(DateTime.UtcNow.AddMonths(6)),
                DiscountPercent = discountPercent,
                DiscountedUnitPrice = salePrice,
                IsManualDiscountOverride = true,
                IsDamaged = false
            });
            _db.Inventory.Add(lots[0]);
        }
        else
        {
            foreach (var lot in lots)
            {
                lot.IsManualDiscountOverride = true;
                lot.DiscountPercent = discountPercent;
                lot.DiscountedUnitPrice = salePrice;
            }
        }

        await _db.SaveChangesAsync(cancellationToken);

        return new SetProductDealResult(
            product.Id,
            product.Name,
            product.UnitPrice,
            discountPercent,
            salePrice,
            lots.Count);
    }

    public async Task MarkDamagedAsync(MarkDamagedRequest request, CancellationToken cancellationToken = default)
    {
        List<Guid>? accessibleStoreIds = _storeScope.CanAccessAllStores
            ? null
            : (await _storeScope.GetAccessibleStoreIdsAsync(cancellationToken)).ToList();

        InventoryItem item = accessibleStoreIds is null
            ? await _db.Inventory.Include(i => i.Product)
                .FirstOrDefaultAsync(i => i.Id == request.InventoryItemId, cancellationToken)
            : await _db.Inventory.Include(i => i.Product)
                .FirstOrDefaultAsync(i => i.Id == request.InventoryItemId && accessibleStoreIds.Contains(i.Product.StoreId), cancellationToken);

        if (item is null)
            throw new InvalidOperationException("Inventory item not found.");

        var alreadyDamaged = item.IsDamaged;
        item.IsDamaged = true;
        item.DamageNotes = request.DamageNotes?.Trim();
        // Ignore any discount on this request — app deals are set only from the Deals tab.

        await _db.SaveChangesAsync(cancellationToken);

        if (!alreadyDamaged && item.Quantity > item.ReservedQuantity)
        {
            try
            {
                await _imperfectSaleWatches.NotifyImperfectSaleAvailableAsync(cancellationToken);
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Imperfect-sale notify failed after marking inventory {InventoryItemId}", item.Id);
            }
        }
    }

    public async Task<SlowMovingReportResponse> GetSlowMovingReportAsync(Guid storeId, int lookbackDays = 14, CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);
        var items = await BuildSlowMovingItemsAsync([storeId], lookbackDays, cancellationToken);
        return new SlowMovingReportResponse(storeId, Math.Max(1, lookbackDays), items);
    }

    public async Task<OwnerOperationsOverviewDto> GetOperationsOverviewAsync(CancellationToken cancellationToken = default)
    {
        var storeIds = _storeScope.CanAccessAllStores
            ? await _db.Stores.AsNoTracking().Where(s => s.IsActive).Select(s => s.Id).ToListAsync(cancellationToken)
            : (await _storeScope.GetAccessibleStoreIdsAsync(cancellationToken)).ToList();

        var insights = await GetOverviewInsightsAsync(storeIds, cancellationToken);

        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        var warningThrough = today.AddDays(OwnerInventoryAlertRules.ExpiryWarningDays);
        var expiringSoon = storeIds.Count == 0
            ? 0
            : await _db.Inventory.AsNoTracking()
                .Include(i => i.Product)
                .Where(i =>
                    storeIds.Contains(i.Product.StoreId) &&
                    !i.NeedsOwnerExpiry &&
                    i.ExpiryDate >= today &&
                    i.ExpiryDate <= warningThrough &&
                    i.Quantity > i.ReservedQuantity)
                .CountAsync(cancellationToken);

        var unreadByType = await _db.Notifications.AsNoTracking()
            .Where(n => n.UserId == _currentUser.UserId && !n.IsRead && InventoryAlertTypes.Contains(n.Type))
            .GroupBy(n => n.Type)
            .Select(g => new { Type = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.Type, x => x.Count, cancellationToken);

        var unreadSlow = unreadByType.GetValueOrDefault(NotificationType.SlowMovingStock);
        var unreadExpiry = unreadByType.GetValueOrDefault(NotificationType.ExpiryAlert);
        var unreadLowStock = unreadByType.GetValueOrDefault(NotificationType.LowStock);
        var unreadShelfVacancy = unreadByType.GetValueOrDefault(NotificationType.ShelfVacancyRisk);

        var pendingExpiry = storeIds.Count == 0
            ? 0
            : await _db.Inventory.AsNoTracking()
                .Include(i => i.Product)
                .Where(i => storeIds.Contains(i.Product.StoreId) && i.NeedsOwnerExpiry && i.Quantity > 0)
                .CountAsync(cancellationToken);

        var openTodos = storeIds.Count == 0
            ? 0
            : await _db.OwnerTasks.AsNoTracking()
                .Where(t => storeIds.Contains(t.StoreId) && !t.IsCompleted)
                .CountAsync(cancellationToken);

        var scheduledPickups = storeIds.Count == 0
            ? 0
            : await _db.PickupVisits.AsNoTracking()
                .Where(v => storeIds.Contains(v.StoreId) && v.Status == PickupVisitStatus.Scheduled)
                .CountAsync(cancellationToken);

        var expirySavings = insights.ExpirySavings;

        return new OwnerOperationsOverviewDto(
            insights.SlowMovingCount,
            unreadSlow,
            expiringSoon,
            pendingExpiry,
            true,
            unreadExpiry,
            unreadLowStock,
            unreadShelfVacancy,
            openTodos,
            scheduledPickups,
            expirySavings.WasteAvoidedAud,
            expirySavings.UnitsSold,
            expirySavings.CustomerDiscountAud,
            insights.LowStockRestock);
    }

    private sealed record OverviewInsights(
        int SlowMovingCount,
        ExpiryAlertSavingsCalculator.Result ExpirySavings,
        LowStockRestockSuggestionDto[] LowStockRestock);

    /// <summary>Slow movers, expiry savings, and restock picks scan the whole catalogue, so they are cached briefly per store set.</summary>
    private async Task<OverviewInsights> GetOverviewInsightsAsync(List<Guid> storeIds, CancellationToken cancellationToken)
    {
        if (_cache is null)
            return await BuildOverviewInsightsAsync(storeIds, cancellationToken);

        var key = "overview-insights:" + string.Join(",", storeIds.OrderBy(id => id));
        if (_cache.TryGetValue(key, out OverviewInsights? cached) && cached is not null)
            return cached;

        var built = await BuildOverviewInsightsAsync(storeIds, cancellationToken);
        _cache.Set(key, built, OverviewInsightsCacheTtl);
        return built;
    }

    private async Task<OverviewInsights> BuildOverviewInsightsAsync(List<Guid> storeIds, CancellationToken cancellationToken)
    {
        var slowItems = storeIds.Count == 0
            ? []
            : await BuildSlowMovingItemsAsync(storeIds, 14, cancellationToken);

        var expirySavings = await ComputeExpiryAlertSavingsAsync(storeIds, cancellationToken);

        var lowStockRestock = Array.Empty<LowStockRestockSuggestionDto>();
        if (storeIds.Count > 0)
        {
            var lowStockRows = await _db.Inventory.AsNoTracking()
                .Where(i =>
                    storeIds.Contains(i.Product.StoreId) &&
                    i.Quantity > i.ReservedQuantity)
                .Select(i => new
                {
                    i.ProductId,
                    i.Product.StoreId,
                    i.Product.Name,
                    Available = i.Quantity - i.ReservedQuantity
                })
                .ToListAsync(cancellationToken);

            var lowStockItems = lowStockRows
                .GroupBy(x => x.ProductId)
                .Select(g => (
                    ProductId: g.Key,
                    StoreId: g.First().StoreId,
                    Name: g.First().Name,
                    Available: g.Sum(x => x.Available)))
                .Where(x =>
                    x.Available > 0 &&
                    x.Available <= OwnerInventoryAlertRules.LowStockThreshold)
                .OrderBy(x => x.Available)
                .ThenBy(x => x.Name, StringComparer.OrdinalIgnoreCase)
                .Take(8)
                .ToList();

            var suggestions = await LoadLowStockRestockSuggestionsAsync(lowStockItems, cancellationToken);
            lowStockRestock = suggestions
                .Select(s => new LowStockRestockSuggestionDto(
                    s.ProductId,
                    s.ProductName,
                    s.AvailableQty,
                    s.SameLine,
                    s.SameSupplier,
                    s.SameAvgUnitCost,
                    s.IsCheapestMatched,
                    s.AlternativeKind,
                    s.AlternativeProductName,
                    s.AlternativeSupplier,
                    s.AlternativeAvgUnitCost,
                    s.AlternativeLine))
                .ToArray();
        }

        return new OverviewInsights(slowItems.Count, expirySavings, lowStockRestock);
    }

    private async Task<ExpiryAlertSavingsCalculator.Result> ComputeExpiryAlertSavingsAsync(
        List<Guid> storeIds,
        CancellationToken cancellationToken)
    {
        if (storeIds.Count == 0)
            return new ExpiryAlertSavingsCalculator.Result(0m, 0, 0m, 0);

        var lookbackStart = DateTime.UtcNow.AddDays(-ExpiryAlertSavingsCalculator.DefaultLookbackDays);
        // Alerts may have fired before the 30-day sales window.
        var alertLookbackStart = lookbackStart.AddDays(-OwnerInventoryAlertRules.ExpiryWarningDays);

        var ownerIds = await _db.Stores.AsNoTracking()
            .Where(s => storeIds.Contains(s.Id))
            .Select(s => s.OwnerId)
            .Distinct()
            .ToListAsync(cancellationToken);

        var alertRows = await _db.Notifications.AsNoTracking()
            .Where(n =>
                n.Type == NotificationType.ExpiryAlert &&
                ownerIds.Contains(n.UserId) &&
                n.CreatedAtUtc >= alertLookbackStart)
            .Select(n => new { n.Message, n.CreatedAtUtc })
            .ToListAsync(cancellationToken);

        var alertStamps = new List<ExpiryAlertSavingsCalculator.AlertStamp>();
        foreach (var row in alertRows)
        {
            var inventoryId = ExpiryAlertSavingsCalculator.TryParseInventoryId(row.Message);
            if (inventoryId is null)
                continue;
            alertStamps.Add(new ExpiryAlertSavingsCalculator.AlertStamp(inventoryId.Value, row.CreatedAtUtc));
        }

        var earliestAlerts = ExpiryAlertSavingsCalculator.ParseEarliestAlerts(alertStamps);

        var soldRows = await _db.OrderItems.AsNoTracking()
            .Where(oi =>
                storeIds.Contains(oi.Order.StoreId) &&
                oi.Order.Status != OrderStatus.Cancelled &&
                oi.Order.PlacedAtUtc != null &&
                oi.Order.PlacedAtUtc >= lookbackStart &&
                oi.ExpiryDate != null &&
                oi.Quantity > 0)
            .Select(oi => new
            {
                oi.InventoryItemId,
                PlacedAtUtc = oi.Order.PlacedAtUtc!.Value,
                oi.ExpiryDate,
                oi.Quantity,
                oi.UnitPrice,
                oi.DiscountedUnitPrice,
                oi.DiscountPercent,
                UnitCostPrice = oi.InventoryItem != null ? (decimal?)oi.InventoryItem.UnitCostPrice : null
            })
            .ToListAsync(cancellationToken);

        var lines = soldRows
            .Select(r => new ExpiryAlertSavingsCalculator.SoldLine(
                r.InventoryItemId,
                r.PlacedAtUtc,
                r.ExpiryDate,
                r.Quantity,
                r.UnitPrice,
                r.DiscountedUnitPrice,
                r.UnitCostPrice is > 0m ? r.UnitCostPrice : null,
                r.DiscountPercent))
            .ToList();

        return ExpiryAlertSavingsCalculator.Compute(
            lines,
            earliestAlerts,
            OwnerInventoryAlertRules.ExpiryWarningDays,
            lookbackStart);
    }

    public async Task<int> CreateSlowMovingStockAlertsAsync(int lookbackDays = 14, List<Guid>? storeIds = null, CancellationToken cancellationToken = default)
    {
        lookbackDays = Math.Max(1, lookbackDays);
        var targetStoreIds = storeIds ?? await _db.Stores.AsNoTracking()
            .Where(s => s.IsActive)
            .Select(s => s.Id)
            .ToListAsync(cancellationToken);

        if (targetStoreIds.Count == 0)
            return 0;

        var slowItems = await BuildSlowMovingItemsAsync(targetStoreIds, lookbackDays, cancellationToken);
        if (slowItems.Count == 0)
            return 0;

        var blocking = await LoadBlockingAlertKeysAsync(
            NotificationType.SlowMovingStock,
            DateTime.UtcNow.AddDays(-7),
            cancellationToken);

        var productIds = slowItems.Select(i => i.ProductId).Distinct().ToList();
        var owners = await _db.Products.AsNoTracking()
            .Include(p => p.Store)
            .Where(p => productIds.Contains(p.Id))
            .Select(p => new { p.Id, p.Store.OwnerId })
            .ToDictionaryAsync(p => p.Id, p => p.OwnerId, cancellationToken);

        var notifications = new List<Notification>();
        foreach (var item in slowItems)
        {
            if (!owners.TryGetValue(item.ProductId, out var ownerId))
                continue;

            if (!blocking.Add((ownerId, OwnerInventoryAlertRules.ProductKey(item.ProductId))))
                continue;

            notifications.Add(new Notification
            {
                UserId = ownerId,
                Title = "Slow-moving stock alert",
                Message = SlowMovingStockAnalyzer.BuildAlertMessage(
                    item.ProductId,
                    item.ProductName,
                    item.OnHandQuantity,
                    item.UnitsSoldInPeriod,
                    lookbackDays),
                Type = NotificationType.SlowMovingStock,
                IsRead = false
            });
        }

        if (notifications.Count == 0)
            return 0;

        _db.Notifications.AddRange(notifications);
        await _db.SaveChangesAsync(cancellationToken);
        return notifications.Count;
    }

    public async Task<int> CreateShelfVacancyAlertsAsync(List<Guid>? storeIds = null, CancellationToken cancellationToken = default)
    {
        var notifications = await BuildShelfVacancyNotificationsAsync(storeIds, cancellationToken);
        return await SaveOwnerNotificationsAsync(notifications, cancellationToken);
    }

    private async Task<List<Notification>> BuildShelfVacancyNotificationsAsync(
        List<Guid>? storeIds,
        CancellationToken cancellationToken)
    {
        var targetStoreIds = storeIds ?? await _db.Stores.AsNoTracking()
            .Where(s => s.IsActive)
            .Select(s => s.Id)
            .ToListAsync(cancellationToken);

        if (targetStoreIds.Count == 0)
            return [];

        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        var todayStart = today.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);

        var hotSales = await _db.SaleEvents.AsNoTracking()
            .Where(s => targetStoreIds.Contains(s.StoreId)
                && s.ProductId != null
                && s.SoldAtUtc >= todayStart)
            .GroupBy(s => s.ProductId!.Value)
            .Select(g => new { ProductId = g.Key, Qty = g.Sum(x => x.Quantity) })
            .Where(x => x.Qty > HighVelocitySaleAnalyzer.DailyUnitsThreshold)
            .ToListAsync(cancellationToken);

        if (hotSales.Count == 0)
            return [];

        var productIds = hotSales.Select(x => x.ProductId).ToList();
        var products = await _db.Products.AsNoTracking()
            .Include(p => p.Store)
            .Where(p => productIds.Contains(p.Id))
            .Select(p => new { p.Id, p.Name, OwnerId = p.Store.OwnerId })
            .ToListAsync(cancellationToken);

        var recentAlerts = await _db.Notifications.AsNoTracking()
            .Where(n => n.Type == NotificationType.ShelfVacancyRisk && n.CreatedAtUtc >= todayStart)
            .Select(n => new { n.UserId, n.Message })
            .ToListAsync(cancellationToken);

        var qtyMap = hotSales.ToDictionary(x => x.ProductId, x => x.Qty);
        var notifications = new List<Notification>();

        foreach (var product in products)
        {
            if (!qtyMap.TryGetValue(product.Id, out var qty))
                continue;

            if (recentAlerts.Any(a =>
                    a.UserId == product.OwnerId &&
                    HighVelocitySaleAnalyzer.MessageMatchesProductAndDate(a.Message, product.Id, today)))
                continue;

            notifications.Add(new Notification
            {
                UserId = product.OwnerId,
                Title = "Shelf likely vacant",
                Message = HighVelocitySaleAnalyzer.BuildAlertMessage(product.Id, product.Name, qty, today),
                Type = NotificationType.ShelfVacancyRisk,
                IsRead = false
            });
        }

        return notifications;
    }

    private async Task<List<SlowMovingItemDto>> BuildSlowMovingItemsAsync(
        IReadOnlyList<Guid> storeIds,
        int lookbackDays,
        CancellationToken cancellationToken)
    {
        lookbackDays = Math.Max(1, lookbackDays);
        var lookbackStart = DateTime.UtcNow.AddDays(-lookbackDays);

        var inventory = await _db.Inventory
            .AsNoTracking()
            .Include(i => i.Product)
            .Where(i => storeIds.Contains(i.Product.StoreId) && i.Quantity > i.ReservedQuantity)
            .ToListAsync(cancellationToken);

        if (inventory.Count == 0)
            return [];

        var productIds = inventory.Select(i => i.ProductId).Distinct().ToList();

        var sales = await _db.SaleEvents
            .AsNoTracking()
            .Where(s => storeIds.Contains(s.StoreId)
                && s.ProductId != null
                && productIds.Contains(s.ProductId.Value)
                && s.SoldAtUtc >= lookbackStart)
            .GroupBy(s => s.ProductId!.Value)
            .Select(g => new
            {
                ProductId = g.Key,
                Qty = g.Sum(x => x.Quantity),
                LastSale = g.Max(x => x.SoldAtUtc)
            })
            .ToListAsync(cancellationToken);

        var salesMap = sales.ToDictionary(x => x.ProductId, x => (x.Qty, x.LastSale));

        var items = new List<SlowMovingItemDto>();
        foreach (var group in inventory.GroupBy(i => i.ProductId))
        {
            var product = group.First().Product;
            var onHand = group.Sum(i => i.Quantity - i.ReservedQuantity);
            var sold = salesMap.TryGetValue(product.Id, out var stats) ? stats.Qty : 0;

            if (!SlowMovingStockAnalyzer.IsSlowMoving(onHand, sold))
                continue;

            int? daysSinceLastSale = salesMap.TryGetValue(product.Id, out var saleStats)
                ? (int)Math.Floor((DateTime.UtcNow - saleStats.LastSale).TotalDays)
                : lookbackDays;

            var primaryLot = group.OrderBy(i => i.ExpiryDate).First();

            items.Add(new SlowMovingItemDto(
                product.Id,
                product.Name,
                product.Category,
                primaryLot.Id,
                onHand,
                sold,
                daysSinceLastSale,
                SlowMovingStockAnalyzer.SellThroughRate(onHand, sold)));
        }

        return items
            .OrderByDescending(i => i.OnHandQuantity)
            .ThenBy(i => i.SellThroughRate)
            .ToList();
    }

    // Expiry-based auto-discounts removed — deals are set only via Deals (set-deal).

    private static async Task<List<InventoryUploadRow>> ParseRowsAsync(Stream stream, string fileName, CancellationToken cancellationToken)
    {
        var ext = Path.GetExtension(fileName).ToLowerInvariant();
        return ext switch
        {
            ".csv" => await ParseCsvAsync(stream, cancellationToken),
            ".xlsx" or ".xls" => ParseExcel(stream),
            _ => throw new InvalidOperationException("Only CSV and Excel files are supported.")
        };
    }

    private static async Task<List<InventoryUploadRow>> ParseCsvAsync(Stream stream, CancellationToken cancellationToken)
    {
        using var reader = new StreamReader(stream);
        using var csv = new CsvReader(reader, CultureInfo.InvariantCulture);
        var rows = new List<InventoryUploadRow>();
        await foreach (var record in csv.GetRecordsAsync<InventoryCsvRow>(cancellationToken))
            rows.Add(new InventoryUploadRow(record.ProductId, record.Quantity, DateOnly.Parse(record.ExpiryDate), record.LotNumber));
        return rows;
    }

    private static List<InventoryUploadRow> ParseExcel(Stream stream)
    {
        using var wb = new XLWorkbook(stream);
        var ws = wb.Worksheet(1);
        var rows = new List<InventoryUploadRow>();
        foreach (var row in ws.RowsUsed().Skip(1))
            rows.Add(new InventoryUploadRow(row.Cell(1).GetValue<Guid>(), row.Cell(2).GetValue<int>(), DateOnly.FromDateTime(row.Cell(3).GetDateTime()), string.IsNullOrWhiteSpace(row.Cell(4).GetString()) ? null : row.Cell(4).GetString()));
        return rows;
    }

    private sealed class InventoryCsvRow
    {
        public Guid ProductId { get; set; }
        public int Quantity { get; set; }
        public string ExpiryDate { get; set; } = string.Empty;
        public string? LotNumber { get; set; }
    }

    public async Task<IReadOnlyList<PendingExpiryItemDto>> GetPendingExpiryAsync(
        Guid storeId,
        CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);

        return await _db.Inventory.AsNoTracking()
            .Include(i => i.Product)
            .Where(i => i.Product.StoreId == storeId && i.NeedsOwnerExpiry && i.Quantity > 0)
            .OrderBy(i => i.Product.Name)
            .Select(i => new PendingExpiryItemDto(
                i.Id,
                i.ProductId,
                i.Product.Barcode ?? "",
                i.Product.Sku,
                i.Product.Name,
                i.Quantity,
                i.LotNumber))
            .ToListAsync(cancellationToken);
    }

    public async Task<SetExpiryResult> SetExpiryBySkuAsync(
        SetExpiryBySkuRequest request,
        CancellationToken cancellationToken = default)
    {
        await _setExpiryValidator.ValidateAndThrowAsync(request, cancellationToken);
        await _storeScope.EnsureCanAccessStoreAsync(request.StoreId, cancellationToken);

        var product = await ResolveProductByCodeAsync(request.StoreId, barcode: null, sku: request.Sku, cancellationToken)
            ?? throw new InvalidOperationException($"Product with SKU '{request.Sku.Trim()}' was not found in your store.");

        return await ApplyExpiryAsync(product, request.ExpiryDate, request.LotNumber, cancellationToken);
    }

    public async Task<SetExpiryResult> SetExpiryByBarcodeAsync(
        SetExpiryByBarcodeRequest request,
        CancellationToken cancellationToken = default)
    {
        await _setExpiryByBarcodeValidator.ValidateAndThrowAsync(request, cancellationToken);
        await _storeScope.EnsureCanAccessStoreAsync(request.StoreId, cancellationToken);

        var product = await ResolveProductByCodeAsync(request.StoreId, barcode: request.Barcode, sku: null, cancellationToken)
            ?? throw new InvalidOperationException($"Product with barcode '{request.Barcode.Trim()}' was not found in your store.");

        return await ApplyExpiryAsync(product, request.ExpiryDate, request.LotNumber, cancellationToken);
    }

    private async Task<Product?> ResolveProductByCodeAsync(
        Guid storeId,
        string? barcode,
        string? sku,
        CancellationToken cancellationToken)
    {
        if (!string.IsNullOrWhiteSpace(barcode))
        {
            var match = await _catalog.GetProductByBarcodeAsync(storeId, barcode, cancellationToken);
            if (match is not null)
                return await _db.Products.FirstOrDefaultAsync(p => p.Id == match.ProductId && p.StoreId == storeId, cancellationToken);
        }

        if (string.IsNullOrWhiteSpace(sku))
            return null;

        var trimmedSku = sku.Trim();
        var bySku = await _db.Products
            .FirstOrDefaultAsync(p => p.StoreId == storeId && p.Sku == trimmedSku, cancellationToken);
        if (bySku is not null)
            return bySku;

        return await ResolveProductByCodeAsync(storeId, barcode: trimmedSku, sku: null, cancellationToken);
    }

    private async Task<SetExpiryResult> ApplyExpiryAsync(
        Product product,
        DateOnly expiryDate,
        string? lotNumber,
        CancellationToken cancellationToken)
    {
        var lot = string.IsNullOrWhiteSpace(lotNumber) ? null : lotNumber.Trim();
        var inventory = lot is null
            ? await _db.Inventory
                .Where(i => i.ProductId == product.Id && (i.NeedsOwnerExpiry || i.LotNumber == "WC-SYNC"))
                .OrderByDescending(i => i.NeedsOwnerExpiry)
                .FirstOrDefaultAsync(cancellationToken)
            : await _db.Inventory
                .FirstOrDefaultAsync(i => i.ProductId == product.Id && i.LotNumber == lot, cancellationToken);

        if (inventory is null)
        {
            inventory = new InventoryItem
            {
                ProductId = product.Id,
                Quantity = 0,
                ReservedQuantity = 0,
                LotNumber = lot ?? "OWNER",
                ExpiryDate = expiryDate
            };
            _db.Inventory.Add(inventory);
        }
        else if (lot is not null && inventory.LotNumber != lot)
        {
            inventory = new InventoryItem
            {
                ProductId = product.Id,
                Quantity = 0,
                ReservedQuantity = 0,
                LotNumber = lot,
                ExpiryDate = expiryDate
            };
            _db.Inventory.Add(inventory);
        }

        inventory.ExpiryDate = expiryDate;
        inventory.NeedsOwnerExpiry = false;
        inventory.IsManualExpiryOverride = true;
        // Do not auto-apply expiry discounts — deals are created only from the Deals tab.

        await _db.SaveChangesAsync(cancellationToken);

        return new SetExpiryResult(
            inventory.Id,
            ProductCodeResolver.DisplayCode(product),
            product.Sku,
            inventory.ExpiryDate,
            inventory.DiscountPercent);
    }

    private async Task<bool> CatalogHasBarcodeAsync(Guid storeId, string? barcode, CancellationToken cancellationToken)
    {
        var keys = BarcodeNormalizer.MatchKeys(barcode);
        if (keys.Count == 0)
            return false;

        var barcodes = await _db.Products.AsNoTracking()
            .Where(p => p.StoreId == storeId && p.IsActive && p.Barcode != null)
            .Select(p => p.Barcode!)
            .ToListAsync(cancellationToken);

        return barcodes.Any(stored => BarcodeNormalizer.MatchKeys(stored).Any(k => keys.Contains(k)));
    }

    private async Task RememberSupplierCodeAsync(
        Guid storeId,
        string? supplierName,
        string? supplierCode,
        Guid productId,
        CancellationToken cancellationToken)
    {
        var supplier = (supplierName ?? string.Empty).Trim().ToLowerInvariant();
        var code = (supplierCode ?? string.Empty).Trim();
        if (supplier.Length == 0 || code.Length == 0 || productId == Guid.Empty)
            return;

        var existing = await _db.SupplierProductCodes
            .FirstOrDefaultAsync(
                m => m.StoreId == storeId && m.SupplierName == supplier && m.SupplierCode == code,
                cancellationToken);

        if (existing is null)
        {
            _db.SupplierProductCodes.Add(new SupplierProductCode
            {
                StoreId = storeId,
                SupplierName = supplier,
                SupplierCode = code,
                ProductId = productId
            });
            return;
        }

        if (existing.ProductId != productId)
        {
            existing.ProductId = productId;
            existing.UpdatedAtUtc = DateTime.UtcNow;
        }
    }

    public async Task<ReceiveStockResult> ReceiveStockByBarcodeAsync(
        ReceiveStockByBarcodeRequest request,
        CancellationToken cancellationToken = default)
    {
        await _receiveStockValidator.ValidateAndThrowAsync(request, cancellationToken);
        await _storeScope.EnsureCanAccessStoreAsync(request.StoreId, cancellationToken);

        var barcodeDigits = BarcodeNormalizer.DigitsOnly(request.Barcode);
        Product product;
        int previousOnHand;

        if (request.ProductId is Guid productId)
        {
            product = await _db.Products
                .FirstOrDefaultAsync(p => p.Id == productId && p.StoreId == request.StoreId, cancellationToken)
                ?? throw new InvalidOperationException("Product not found in your store.");

            await EnsureBarcodeAvailableAsync(request.StoreId, barcodeDigits, product.Id, cancellationToken);
            product.Barcode = barcodeDigits;

            previousOnHand = await _db.Inventory
                .Where(i => i.ProductId == product.Id)
                .SumAsync(i => i.Quantity - i.ReservedQuantity, cancellationToken);
        }
        else
        {
            var existing = await _catalog.GetProductByBarcodeAsync(request.StoreId, request.Barcode, cancellationToken);
            if (existing is null)
                throw new InvalidOperationException("Product is not in your catalog yet. Link an existing item or add it as new.");

            product = await _db.Products
                .FirstAsync(p => p.Id == existing.ProductId && p.StoreId == request.StoreId, cancellationToken);

            previousOnHand = existing.StockOnHand;
        }

        product.Name = request.Name.Trim();
        product.UnitPrice = request.UnitPrice;
        ProductCodeResolver.EnsureSku(product, request.Sku);
        ProductCodeResolver.EnsureStockCode(product, request.StockCode);

        var lot = string.IsNullOrWhiteSpace(request.LotNumber) ? "OWNER" : request.LotNumber.Trim();
        var inventory = await _db.Inventory
            .FirstOrDefaultAsync(
                i => i.ProductId == product.Id && i.ExpiryDate == request.ExpiryDate && i.LotNumber == lot,
                cancellationToken);

        if (inventory is null)
        {
            inventory = new InventoryItem
            {
                ProductId = product.Id,
                Quantity = request.QuantityToAdd,
                ReservedQuantity = 0,
                ExpiryDate = request.ExpiryDate,
                LotNumber = lot,
                DiscountPercent = 0m,
                DiscountedUnitPrice = product.UnitPrice,
                NeedsOwnerExpiry = false,
                IsManualExpiryOverride = true,
                IsManualDiscountOverride = false,
                UnitCostPrice = request.UnitCostPrice,
                TaxType = request.TaxType
            };
            _db.Inventory.Add(inventory);
        }
        else
        {
            ApplyReceiveCost(inventory, request.QuantityToAdd, request.UnitCostPrice, request.TaxType);
            inventory.Quantity += request.QuantityToAdd;
            inventory.ExpiryDate = request.ExpiryDate;
            inventory.NeedsOwnerExpiry = false;
            inventory.IsManualExpiryOverride = true;
            // Preserve any deal set from the Deals tab; do not auto-discount on receive.
        }

        await _db.SaveChangesAsync(cancellationToken);

        _db.StockReceipts.Add(new StockReceipt
        {
            StoreId = request.StoreId,
            ProductId = product.Id,
            InventoryItemId = inventory.Id,
            SupplierName = NormalizeSupplierName(request.SupplierName),
            InvoiceNumber = NormalizeInvoiceNumber(request.InvoiceNumber),
            Quantity = request.QuantityToAdd,
            UnitCostPrice = request.UnitCostPrice,
            ExpiryDate = request.ExpiryDate,
            ReceivedAtUtc = DateTime.UtcNow
        });

        await _db.SaveChangesAsync(cancellationToken);

        var newOnHand = previousOnHand + request.QuantityToAdd;
        var totalCostPrice = request.UnitCostPrice * request.QuantityToAdd;

        if (previousOnHand <= 0 && newOnHand > 0)
        {
            try
            {
                await _stockWatches.NotifyBackInStockAsync(product.Id, cancellationToken);
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Back-in-stock notify failed for product {ProductId}", product.Id);
            }

            if (inventory.IsDamaged)
            {
                try
                {
                    await _imperfectSaleWatches.NotifyImperfectSaleAvailableAsync(cancellationToken);
                }
                catch (Exception ex)
                {
                    _logger.LogWarning(ex, "Imperfect-sale notify failed for product {ProductId}", product.Id);
                }
            }
        }

        return new ReceiveStockResult(
            product.Id,
            inventory.Id,
            BarcodeNormalizer.DigitsOnly(request.Barcode),
            product.Sku ?? "",
            ProductCodeResolver.PosStockCode(product),
            product.Name,
            previousOnHand,
            request.QuantityToAdd,
            newOnHand,
            inventory.ExpiryDate,
            inventory.DiscountPercent,
            request.UnitCostPrice,
            totalCostPrice,
            inventory.TaxType);
    }

    public async Task<ReceiveStockBatchResult> ReceiveStockBatchAsync(
        ReceiveStockBatchRequest request,
        CancellationToken cancellationToken = default)
    {
        await _receiveStockBatchValidator.ValidateAndThrowAsync(request, cancellationToken);
        await _storeScope.EnsureCanAccessStoreAsync(request.StoreId, cancellationToken);

        if (_db is not DbContext context)
            throw new InvalidOperationException("Database context is not available.");

        var useTransaction = context.Database.ProviderName != "Microsoft.EntityFrameworkCore.InMemory";
        var transaction = useTransaction
            ? await context.Database.BeginTransactionAsync(cancellationToken)
            : null;
        var results = new List<ReceiveStockResult>();
        var errors = new List<string>();
        var imageFillProductIds = new HashSet<Guid>();

        try
        {
            foreach (var (line, index) in request.Lines.Select((line, index) => (line, index)))
            {
                var supplierName = line.SupplierName ?? request.SupplierName;
                var invoiceNumber = request.InvoiceNumber;
                try
                {
                    Guid savedProductId;
                    var barcodeAlreadyInCatalog = line.CreateIfMissing
                        && await CatalogHasBarcodeAsync(request.StoreId, line.Barcode, cancellationToken);

                    if (line.CreateIfMissing && !barcodeAlreadyInCatalog)
                    {
                        var created = await _catalog.CreateProductFromBarcodeAsync(
                            new CreateProductFromBarcodeRequest(
                                request.StoreId,
                                line.Barcode,
                                line.Name,
                                line.Category,
                                line.UnitPrice,
                                line.UnitCostPrice,
                                line.TaxType,
                                line.Sku,
                                line.QuantityToAdd,
                                line.ExpiryDate,
                                line.ProductId,
                                supplierName,
                                invoiceNumber,
                                line.StockCode),
                            cancellationToken);
                        savedProductId = created.ProductId;
                        imageFillProductIds.Add(created.ProductId);
                    }
                    else
                    {
                        var result = await ReceiveStockByBarcodeAsync(
                            new ReceiveStockByBarcodeRequest(
                                request.StoreId,
                                line.Barcode,
                                line.Name,
                                line.Sku,
                                line.UnitPrice,
                                line.UnitCostPrice,
                                line.TaxType,
                                line.QuantityToAdd,
                                line.ExpiryDate,
                                line.ProductId,
                                LotNumber: null,
                                SupplierName: supplierName,
                                InvoiceNumber: invoiceNumber,
                                StockCode: line.StockCode),
                            cancellationToken);
                        savedProductId = result.ProductId;
                        results.Add(result);
                        imageFillProductIds.Add(result.ProductId);
                    }

                    await RememberSupplierCodeAsync(
                        request.StoreId,
                        supplierName,
                        line.SupplierCode,
                        savedProductId,
                        cancellationToken);
                }
                catch (Exception ex)
                {
                    errors.Add($"Row {index + 1} ({line.Name}): {ex.Message}");
                }
            }

            if (errors.Count > 0)
            {
                if (transaction is not null)
                    await transaction.RollbackAsync(cancellationToken);
                return new ReceiveStockBatchResult(0, Array.Empty<ReceiveStockResult>(), errors);
            }

            await _db.SaveChangesAsync(cancellationToken);

            if (transaction is not null)
                await transaction.CommitAsync(cancellationToken);

            await TryAutoFillProductImagesAsync(request.StoreId, imageFillProductIds, cancellationToken);

            var syncPausedUntil = await _wooCommerce.PauseSyncForMinutesAsync(request.StoreId, 30, cancellationToken);
            return new ReceiveStockBatchResult(request.Lines.Count, results, errors, syncPausedUntil);
        }
        catch
        {
            if (transaction is not null)
                await transaction.RollbackAsync(cancellationToken);
            throw;
        }
        finally
        {
            if (transaction is not null)
                await transaction.DisposeAsync();
        }
    }

    public async Task<ImportBuyHistoryBatchResult> ImportBuyHistoryBatchAsync(
        ImportBuyHistoryBatchRequest request,
        CancellationToken cancellationToken = default)
    {
        await new ImportBuyHistoryBatchRequestValidator().ValidateAndThrowAsync(request, cancellationToken);

        var store = await ResolveBuyHistoryStoreAsync(request, cancellationToken);
        await _storeScope.EnsureCanAccessStoreAsync(store.Id, cancellationToken);

        if (_db is not DbContext context)
            throw new InvalidOperationException("Database context is not available.");

        var useTransaction = context.Database.ProviderName != "Microsoft.EntityFrameworkCore.InMemory";
        var transaction = useTransaction
            ? await context.Database.BeginTransactionAsync(cancellationToken)
            : null;

        var errors = new List<string>();
        var saved = 0;
        var createdProducts = 0;
        var defaultReceivedAt = request.ReceivedAtUtc ?? DateTime.UtcNow;
        if (defaultReceivedAt.Kind == DateTimeKind.Unspecified)
            defaultReceivedAt = DateTime.SpecifyKind(defaultReceivedAt, DateTimeKind.Utc);

        try
        {
            var storeProducts = await _db.Products
                .Where(p => p.StoreId == store.Id && p.IsActive)
                .ToListAsync(cancellationToken);

            foreach (var (line, index) in request.Lines.Select((line, index) => (line, index)))
            {
                try
                {
                    var supplierName = NormalizeSupplierName(line.SupplierName ?? request.SupplierName);
                    if (supplierName is null)
                        throw new InvalidOperationException("Supplier name is required for buy-history lines.");

                    await EnsureStoreSupplierAsync(store.Id, supplierName, cancellationToken);

                    var product = await ResolveOrCreateHistoryProductAsync(
                        store.Id,
                        storeProducts,
                        line,
                        cancellationToken);
                    if (product.WasCreated)
                    {
                        storeProducts.Add(product.Product);
                        createdProducts++;
                    }

                    var qty = line.Quantity;
                    var expiry = line.ExpiryDate ?? DateOnly.FromDateTime(DateTime.UtcNow.AddYears(2));
                    var receivedAt = line.ReceivedAtUtc ?? defaultReceivedAt;
                    if (receivedAt.Kind == DateTimeKind.Unspecified)
                        receivedAt = DateTime.SpecifyKind(receivedAt, DateTimeKind.Utc);

                    _db.StockReceipts.Add(new StockReceipt
                    {
                        StoreId = store.Id,
                        ProductId = product.Product.Id,
                        InventoryItemId = null,
                        SupplierName = supplierName,
                        InvoiceNumber = NormalizeInvoiceNumber(request.InvoiceNumber),
                        Quantity = qty,
                        UnitCostPrice = line.UnitCostPrice,
                        ExpiryDate = expiry,
                        ReceivedAtUtc = receivedAt
                    });
                    saved++;
                }
                catch (Exception ex)
                {
                    errors.Add($"Row {index + 1} ({line.Name}): {ex.Message}");
                }
            }

            if (errors.Count > 0)
            {
                if (transaction is not null)
                    await transaction.RollbackAsync(cancellationToken);
                return new ImportBuyHistoryBatchResult(store.Id, store.Name, 0, 0, errors);
            }

            await _db.SaveChangesAsync(cancellationToken);
            if (transaction is not null)
                await transaction.CommitAsync(cancellationToken);

            return new ImportBuyHistoryBatchResult(store.Id, store.Name, saved, createdProducts, errors);
        }
        catch
        {
            if (transaction is not null)
                await transaction.RollbackAsync(cancellationToken);
            throw;
        }
        finally
        {
            if (transaction is not null)
                await transaction.DisposeAsync();
        }
    }

    private async Task<Store> ResolveBuyHistoryStoreAsync(
        ImportBuyHistoryBatchRequest request,
        CancellationToken cancellationToken)
    {
        if (request.StoreId is Guid storeId)
        {
            return await _db.Stores.AsNoTracking()
                .FirstOrDefaultAsync(s => s.Id == storeId && s.IsActive, cancellationToken)
                ?? throw new InvalidOperationException("Store not found.");
        }

        if (_currentUser.Role != UserRole.Admin)
            throw new InvalidOperationException("Only admins can import buy history by owner email.");

        var email = request.OwnerEmail!.Trim().ToLowerInvariant();
        var owner = await _db.Users.AsNoTracking()
            .FirstOrDefaultAsync(
                u => u.Email.ToLower() == email && u.Role == UserRole.Owner && u.IsActive,
                cancellationToken)
            ?? throw new InvalidOperationException($"Owner not found for email {request.OwnerEmail}.");

        var store = await _db.Stores.AsNoTracking()
            .Where(s => s.OwnerId == owner.Id && s.IsActive)
            .OrderBy(s => s.CreatedAtUtc)
            .FirstOrDefaultAsync(cancellationToken)
            ?? throw new InvalidOperationException($"Owner {request.OwnerEmail} has no active store.");

        return store;
    }

    private async Task EnsureStoreSupplierAsync(
        Guid storeId,
        string supplierName,
        CancellationToken cancellationToken)
    {
        var exists = await _db.StoreSuppliers.AnyAsync(
            s => s.StoreId == storeId && s.IsActive && s.Name.ToLower() == supplierName.ToLower(),
            cancellationToken);
        if (exists)
            return;

        _db.StoreSuppliers.Add(new StoreSupplier
        {
            StoreId = storeId,
            Name = supplierName.Length > 200 ? supplierName[..200] : supplierName,
            IsActive = true
        });
        await _db.SaveChangesAsync(cancellationToken);
    }

    private async Task<(Product Product, bool WasCreated)> ResolveOrCreateHistoryProductAsync(
        Guid storeId,
        List<Product> storeProducts,
        ImportBuyHistoryLineRequest line,
        CancellationToken cancellationToken)
    {
        if (line.ProductId is Guid productId)
        {
            var byId = storeProducts.FirstOrDefault(p => p.Id == productId)
                ?? await _db.Products.FirstOrDefaultAsync(
                    p => p.Id == productId && p.StoreId == storeId && p.IsActive,
                    cancellationToken);
            if (byId is not null)
                return (byId, false);
            throw new InvalidOperationException("ProductId not found in this store.");
        }

        var barcodeDigits = string.IsNullOrWhiteSpace(line.Barcode)
            ? null
            : BarcodeNormalizer.DigitsOnly(line.Barcode);

        if (!string.IsNullOrWhiteSpace(barcodeDigits) && barcodeDigits.Length >= 8)
        {
            var byBarcode = storeProducts.FirstOrDefault(p => p.Barcode == barcodeDigits);
            if (byBarcode is not null)
                return (byBarcode, false);

            var existing = await _catalog.GetProductByBarcodeAsync(storeId, barcodeDigits, cancellationToken);
            if (existing is not null)
            {
                var product = await _db.Products.FirstAsync(
                    p => p.Id == existing.ProductId && p.StoreId == storeId,
                    cancellationToken);
                return (product, false);
            }
        }

        var name = line.Name.Trim();
        var byName = CatalogDuplicateMerger.FindExactNameMatch(storeProducts, name);
        if (byName is not null)
            return (byName, false);

        if (!line.CreateIfMissing)
            throw new InvalidOperationException("No matching catalog product. Set CreateIfMissing or ProductId.");

        var barcode = !string.IsNullOrWhiteSpace(barcodeDigits) && barcodeDigits.Length >= 8
            ? barcodeDigits
            : BuildSyntheticHistoryBarcode(name, line.Sku);

        if (storeProducts.Any(p => p.Barcode == barcode)
            || await _db.Products.AnyAsync(p => p.StoreId == storeId && p.Barcode == barcode, cancellationToken))
        {
            barcode = BuildSyntheticHistoryBarcode($"{name}|{Guid.NewGuid():N}", line.Sku);
        }

        var unitPrice = line.UnitPrice is > 0
            ? line.UnitPrice.Value
            : Math.Max(0.01m, Math.Round(line.UnitCostPrice * 1.25m, 2));
        var category = string.IsNullOrWhiteSpace(line.Category) ? "General" : line.Category.Trim();

        var productNew = new Product
        {
            StoreId = storeId,
            Barcode = barcode,
            Name = name,
            Category = category,
            UnitPrice = unitPrice,
            IsActive = true
        };
        ProductCodeResolver.EnsureSku(productNew, line.Sku);
        ProductCodeResolver.EnsureStockCode(productNew, line.StockCode);
        _db.Products.Add(productNew);
        await _db.SaveChangesAsync(cancellationToken);
        return (productNew, true);
    }

    private static string BuildSyntheticHistoryBarcode(string name, string? sku)
    {
        var input = $"{name}|{sku}".ToLowerInvariant();
        var hash = System.Security.Cryptography.SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(input));
        var n = BitConverter.ToUInt64(hash, 0) % 10_000_000_000UL;
        return $"2{n:D12}";
    }

    private async Task TryAutoFillProductImagesAsync(
        Guid storeId,
        IEnumerable<Guid> productIds,
        CancellationToken cancellationToken)
    {
        foreach (var productId in productIds.Distinct())
        {
            try
            {
                var result = await _productImageAutoFill.TryFillMissingImageAsync(
                    storeId,
                    productId,
                    cancellationToken);
                if (result.Filled)
                {
                    _logger.LogInformation(
                        "Auto-filled product image for {ProductId}: {Message}",
                        productId,
                        result.Message);
                }
            }
            catch (Exception ex)
            {
                _logger.LogWarning(
                    ex,
                    "Product image auto-fill failed for store {StoreId} product {ProductId}",
                    storeId,
                    productId);
            }
        }
    }

    private static string? NormalizeSupplierName(string? value)
    {
        if (string.IsNullOrWhiteSpace(value))
            return null;

        return value.Trim();
    }

    private static string? NormalizeInvoiceNumber(string? value)
    {
        if (string.IsNullOrWhiteSpace(value))
            return null;

        return value.Trim();
    }

    private static void ApplyReceiveCost(
        InventoryItem inventory,
        int quantityToAdd,
        decimal unitCostPrice,
        StockTaxType taxType)
    {
        var previousQty = inventory.Quantity;
        var totalQty = previousQty + quantityToAdd;
        inventory.UnitCostPrice = totalQty > 0
            ? (previousQty * inventory.UnitCostPrice + quantityToAdd * unitCostPrice) / totalQty
            : unitCostPrice;
        inventory.TaxType = taxType;
    }

    private async Task EnsureBarcodeAvailableAsync(
        Guid storeId,
        string barcodeDigits,
        Guid forProductId,
        CancellationToken cancellationToken)
    {
        if (barcodeDigits.Length < 8)
            throw new InvalidOperationException("Barcode must contain at least 8 digits.");

        var conflict = await _db.Products.AnyAsync(
            p => p.StoreId == storeId
                && p.Id != forProductId
                && p.Barcode != null
                && p.Barcode == barcodeDigits,
            cancellationToken);

        if (conflict)
            throw new InvalidOperationException("This EAN is already linked to another product in your store.");
    }

    public async Task<SeedTestExpiryResult> SeedTestExpiryDatesAsync(Guid storeId, CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);
        return await TestExpirySeeder.SeedAsync(_db, storeId, cancellationToken);
    }

    public async Task<ClearExpiryDataResult> ClearExpiryDataAsync(
        Guid? storeId = null,
        CancellationToken cancellationToken = default)
    {
        if (storeId.HasValue)
            await _storeScope.EnsureCanAccessStoreAsync(storeId.Value, cancellationToken);
        else if (!_storeScope.CanAccessAllStores)
            throw new UnauthorizedAccessException("Admin access required to clear expiry for all stores.");

        return await TestExpirySeeder.ClearAsync(_db, storeId, cancellationToken);
    }
}
