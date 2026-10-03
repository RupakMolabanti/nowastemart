using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Supermarket.Application.Auth.Interfaces;
using Supermarket.Application.Common;

using Supermarket.Application.Common.Interfaces;
using Supermarket.Application.Inventory;
using Supermarket.Application.WooCommerce.Interfaces;
using Supermarket.Application.WooCommerce.Models;
using Supermarket.Domain.Entities;
using Supermarket.Domain.Enums;
using Supermarket.Infrastructure.Inventory;

namespace Supermarket.Infrastructure.WooCommerce;

public sealed class WooCommerceIntegrationService : IWooCommerceIntegrationService
{
    private const int DefaultOrderLookbackDays = 90;

    private readonly IApplicationDbContext _db;
    private readonly IStoreScopeService _storeScope;
    private readonly WooCommerceApiClient _client;
    private readonly WooCommerceOptions _options;
    private readonly IPasswordHasher _passwordHasher;
    private readonly ILogger<WooCommerceIntegrationService> _logger;

    public WooCommerceIntegrationService(
        IApplicationDbContext db,
        IStoreScopeService storeScope,
        WooCommerceApiClient client,
        IOptions<WooCommerceOptions> options,
        IPasswordHasher passwordHasher,
        ILogger<WooCommerceIntegrationService> logger)
    {
        _db = db;
        _storeScope = storeScope;
        _client = client;
        _options = options.Value;
        _passwordHasher = passwordHasher;
        _logger = logger;
    }

    public async Task<WooCommerceConnectionDto?> GetConnectionAsync(Guid storeId, CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);

        var connection = await _db.WooCommerceStoreConnections.AsNoTracking()
            .FirstOrDefaultAsync(c => c.StoreId == storeId, cancellationToken);

        return connection is null ? null : Map(connection);
    }

    public async Task<WooCommerceConnectionDto> ConnectAsync(WooCommerceConnectRequest request, CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(request.StoreId, cancellationToken);

        var siteUrl = WooCommerceApiClient.NormalizeSiteUrl(request.SiteUrl);
        var expiryMetaKey = string.IsNullOrWhiteSpace(request.ExpiryMetaKey)
            ? _options.DefaultExpiryMetaKey
            : request.ExpiryMetaKey.Trim();

        var test = await _client.TestAsync(siteUrl, request.ConsumerKey, request.ConsumerSecret, cancellationToken);
        if (!test.Ok)
            throw new InvalidOperationException($"WooCommerce connection test failed: {test.Message}");

        var store = await _db.Stores.FirstOrDefaultAsync(s => s.Id == request.StoreId, cancellationToken)
            ?? throw new InvalidOperationException("Store not found.");

        store.WooCommerceSiteUrl = siteUrl;

        var connection = await _db.WooCommerceStoreConnections
            .FirstOrDefaultAsync(c => c.StoreId == request.StoreId, cancellationToken);

        if (connection is null)
        {
            connection = new WooCommerceStoreConnection
            {
                StoreId = request.StoreId,
                SiteUrl = siteUrl,
                ConsumerKey = request.ConsumerKey.Trim(),
                ConsumerSecret = request.ConsumerSecret.Trim(),
                ExpiryMetaKey = expiryMetaKey,
                IsActive = true
            };
            _db.WooCommerceStoreConnections.Add(connection);
        }
        else
        {
            connection.SiteUrl = siteUrl;
            connection.ConsumerKey = request.ConsumerKey.Trim();
            connection.ConsumerSecret = request.ConsumerSecret.Trim();
            connection.ExpiryMetaKey = expiryMetaKey;
            connection.IsActive = true;
            connection.LastSyncError = null;
        }

        await _db.SaveChangesAsync(cancellationToken);
        return Map(connection);
    }

    public async Task<WooCommerceTestResult> TestConnectionAsync(Guid storeId, CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);

        var connection = await _db.WooCommerceStoreConnections.AsNoTracking()
            .FirstOrDefaultAsync(c => c.StoreId == storeId && c.IsActive, cancellationToken);

        if (connection is null)
            return new WooCommerceTestResult(false, "No active WooCommerce connection for this store.");

        var test = await _client.TestAsync(connection.SiteUrl, connection.ConsumerKey, connection.ConsumerSecret, cancellationToken);
        return new WooCommerceTestResult(test.Ok, test.Message);
    }

    public async Task<WooCommerceCatalogSyncResult> SyncCatalogAsync(Guid storeId, CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);
        return await SyncCatalogCoreAsync(storeId, cancellationToken);
    }

    private async Task<WooCommerceCatalogSyncResult> SyncCatalogCoreAsync(Guid storeId, CancellationToken cancellationToken)
    {
        var connection = await _db.WooCommerceStoreConnections
            .FirstOrDefaultAsync(c => c.StoreId == storeId && c.IsActive, cancellationToken);

        if (connection is null)
            throw new InvalidOperationException("No active WooCommerce connection for this store.");

        if (IsSyncPaused(connection, out var pausedUntil))
        {
            var message = FormatPauseMessage(pausedUntil);
            _logger.LogInformation("Skipping WooCommerce catalog sync for store {StoreId}: {Message}", storeId, message);
            return new WooCommerceCatalogSyncResult(storeId, 0, 0, 0, 0, 0, 0, [message]);
        }

        // Clear the sticky Integrations error as soon as a new run starts (UI otherwise keeps
        // showing the previous crash for the whole 5–10 minute background job).
        if (!string.IsNullOrWhiteSpace(connection.LastSyncError))
        {
            connection.LastSyncError = null;
            await _db.SaveChangesAsync(cancellationToken);
        }

        var created = 0;
        var updated = 0;
        var inventoryUpdated = 0;
        var skipped = 0;
        var salesInferredFromStock = 0;
        var productsWithStock = 0;
        var errors = new List<string>();
        var totalFetched = 0;
        var syncRunId = Guid.NewGuid();
        var syncTimeUtc = DateTime.UtcNow;

        try
        {
            await CollapseDuplicateWcSyncLotsForStoreAsync(storeId, cancellationToken);

            var storeProducts = await _db.Products
                .Where(p => p.StoreId == storeId && p.IsActive)
                .ToListAsync(cancellationToken);

            await _client.ProcessProductsPagesAsync(
                connection.SiteUrl,
                connection.ConsumerKey,
                connection.ConsumerSecret,
                async batch =>
                {
                    totalFetched += batch.Count;

                    var barcodes = batch
                        .Select(w => BarcodeNormalizer.DigitsOnly(ParseBarcode(w.MetaData)))
                        .Where(b => b.Length >= 8)
                        .Distinct(StringComparer.Ordinal)
                        .ToList();

                    var skus = batch
                        .Select(w => w.Sku?.Trim())
                        .Where(s => !string.IsNullOrWhiteSpace(s))
                        .Select(s => s!)
                        .Distinct(StringComparer.OrdinalIgnoreCase)
                        .ToList();

                    var candidates = await _db.Products
                        .Where(p => p.StoreId == storeId
                            && ((p.Barcode != null && barcodes.Contains(p.Barcode))
                                || (p.Sku != null && skus.Contains(p.Sku))))
                        .ToListAsync(cancellationToken);

                    var (productsByBarcode, productsBySku, productsByStockCode, productsByNormalized) = ProductCodeResolver.BuildLookups(candidates);

                    var productIds = candidates.Select(p => p.Id).ToList();
                    var inventoryByProductId = await LoadWcSyncInventoryByProductAsync(productIds, cancellationToken);

                    foreach (var wc in batch)
                    {
                        try
                        {
                            var sku = wc.Sku?.Trim();
                            var barcode = ParseBarcode(wc.MetaData);
                            var barcodeDigits = BarcodeNormalizer.DigitsOnly(barcode);
                            if (string.IsNullOrWhiteSpace(sku) && barcodeDigits.Length < 8)
                            {
                                skipped++;
                                continue;
                            }

                            var result = UpsertFromWooCommerce(
                                storeId,
                                connection.ExpiryMetaKey,
                                wc,
                                sku,
                                barcodeDigits.Length >= 8 ? barcodeDigits : null,
                                productsByBarcode,
                                productsBySku,
                                productsByStockCode,
                                productsByNormalized,
                                inventoryByProductId,
                                storeProducts,
                                syncRunId,
                                syncTimeUtc);

                            created += result.CreatedProduct ? 1 : 0;
                            updated += result.CreatedProduct ? 0 : 1;
                            inventoryUpdated += result.InventoryUpdated ? 1 : 0;
                            salesInferredFromStock += result.SalesInferred;
                            if (result.StockQuantity != 0)
                                productsWithStock++;
                        }
                        catch (Exception ex)
                        {
                            errors.Add($"{wc.Sku ?? wc.Name}: {ex.Message}");
                        }
                    }

                    await _db.SaveChangesAsync(cancellationToken);
                    _logger.LogInformation(
                        "WooCommerce sync progress for store {StoreId}: fetched {Fetched}, created {Created}, updated {Updated}",
                        storeId,
                        totalFetched,
                        created,
                        updated);
                },
                cancellationToken);

            connection.LastCatalogSyncUtc = DateTime.UtcNow;
            connection.LastProductsSynced = totalFetched;
            connection.LastSyncError = errors.Count == 0 ? null : string.Join("; ", errors.Take(5));
            await _db.SaveChangesAsync(cancellationToken);

            var mergeResult = await CatalogDuplicateMerger.MergeByNormalizedNameAsync(_db, storeId, cancellationToken);
            if (mergeResult.DeactivatedProducts > 0)
            {
                _logger.LogInformation(
                    "WooCommerce sync merged duplicate catalog rows for store {StoreId}: {Groups} groups, {Count} products deactivated",
                    storeId,
                    mergeResult.MergedGroups,
                    mergeResult.DeactivatedProducts);
            }

            return new WooCommerceCatalogSyncResult(storeId, created, updated, inventoryUpdated, skipped, salesInferredFromStock, productsWithStock, errors);
        }
        catch (Exception ex)
        {
            connection.LastSyncError = ex.Message;
            await _db.SaveChangesAsync(cancellationToken);
            throw;
        }
    }

    public async Task<int> SyncAllActiveStoresAsync(CancellationToken cancellationToken = default)
    {
        var storeIds = await _db.WooCommerceStoreConnections.AsNoTracking()
            .Where(c => c.IsActive)
            .Select(c => c.StoreId)
            .ToListAsync(cancellationToken);

        var synced = 0;
        foreach (var storeId in storeIds)
        {
            try
            {
                var connection = await _db.WooCommerceStoreConnections.AsNoTracking()
                    .FirstOrDefaultAsync(c => c.StoreId == storeId && c.IsActive, cancellationToken);
                if (connection is not null && IsSyncPaused(connection, out _))
                    continue;

                await SyncCatalogCoreAsync(storeId, cancellationToken);
                synced++;
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "WooCommerce catalog sync failed for store {StoreId}", storeId);
            }
        }

        return synced;
    }

    public async Task BootstrapFromConfigurationAsync(CancellationToken cancellationToken = default)
    {
        if (!_options.Bootstrap.Enabled)
            return;

        if (string.IsNullOrWhiteSpace(_options.Bootstrap.SiteUrl) ||
            string.IsNullOrWhiteSpace(_options.Bootstrap.ConsumerKey) ||
            string.IsNullOrWhiteSpace(_options.Bootstrap.ConsumerSecret))
        {
            _logger.LogWarning("WooCommerce bootstrap enabled but SiteUrl/ConsumerKey/ConsumerSecret missing.");
            return;
        }

        var siteUrl = WooCommerceApiClient.NormalizeSiteUrl(_options.Bootstrap.SiteUrl);
        var storeCode = (_options.Bootstrap.StoreCode ?? "parramatta").Trim().ToLowerInvariant();
        var storeName = string.IsNullOrWhiteSpace(_options.Bootstrap.StoreName) ? "Parramatta" : _options.Bootstrap.StoreName.Trim();

        var store = await _db.Stores
            .FirstOrDefaultAsync(s => s.ExternalStoreCode == storeCode, cancellationToken);

        if (store is null)
        {
            store = await _db.Stores.FirstOrDefaultAsync(s => s.Name == storeName, cancellationToken);
        }

        if (store is null)
        {
            var ownerEmail = (_options.Bootstrap.OwnerEmail ?? "wordpress-owner@superrmart.com").Trim().ToLowerInvariant();
            var owner = await _db.Users.FirstOrDefaultAsync(u => u.Email == ownerEmail, cancellationToken);
            if (owner is null)
            {
                owner = new User
                {
                    Email = ownerEmail,
                    PasswordHash = _passwordHasher.HashPassword(_options.Bootstrap.OwnerPassword ?? "ChangeMe123!"),
                    FullName = _options.Bootstrap.OwnerFullName ?? "WordPress Store Owner",
                    Role = UserRole.Owner,
                    IsActive = true
                };
                _db.Users.Add(owner);
                await _db.SaveChangesAsync(cancellationToken);
            }

            store = new Store
            {
                OwnerId = owner.Id,
                Name = storeName,
                ExternalStoreCode = storeCode,
                WooCommerceSiteUrl = siteUrl,
                City = storeName,
                IsActive = true
            };
            _db.Stores.Add(store);
            await _db.SaveChangesAsync(cancellationToken);
            _logger.LogInformation("Bootstrap created store {StoreName} ({StoreCode})", storeName, storeCode);
        }
        else
        {
            store.WooCommerceSiteUrl = siteUrl;
            if (string.IsNullOrWhiteSpace(store.ExternalStoreCode))
                store.ExternalStoreCode = storeCode;
        }

        var test = await _client.TestAsync(siteUrl, _options.Bootstrap.ConsumerKey, _options.Bootstrap.ConsumerSecret, cancellationToken);
        if (!test.Ok)
        {
            _logger.LogError("WooCommerce bootstrap test failed: {Message}", test.Message);
            return;
        }

        var expiryMetaKey = string.IsNullOrWhiteSpace(_options.Bootstrap.ExpiryMetaKey)
            ? _options.DefaultExpiryMetaKey
            : _options.Bootstrap.ExpiryMetaKey.Trim();

        var connection = await _db.WooCommerceStoreConnections
            .FirstOrDefaultAsync(c => c.StoreId == store.Id, cancellationToken);

        if (connection is null)
        {
            connection = new WooCommerceStoreConnection
            {
                StoreId = store.Id,
                SiteUrl = siteUrl,
                ConsumerKey = _options.Bootstrap.ConsumerKey.Trim(),
                ConsumerSecret = _options.Bootstrap.ConsumerSecret.Trim(),
                ExpiryMetaKey = expiryMetaKey,
                IsActive = true
            };
            _db.WooCommerceStoreConnections.Add(connection);
        }
        else
        {
            connection.SiteUrl = siteUrl;
            connection.ConsumerKey = _options.Bootstrap.ConsumerKey.Trim();
            connection.ConsumerSecret = _options.Bootstrap.ConsumerSecret.Trim();
            connection.ExpiryMetaKey = expiryMetaKey;
            connection.IsActive = true;
            connection.LastSyncError = null;
        }

        await _db.SaveChangesAsync(cancellationToken);
        _logger.LogInformation("WooCommerce bootstrap connected store {StoreId} to {SiteUrl}", store.Id, siteUrl);

        if (_options.Bootstrap.RunSyncOnStartup)
        {
            var result = await SyncCatalogCoreAsync(store.Id, cancellationToken);
            _logger.LogInformation(
                "WooCommerce bootstrap sync: created={Created}, updated={Updated}, inventory={Inventory}, skipped={Skipped}",
                result.ProductsCreated,
                result.ProductsUpdated,
                result.InventoryUpdated,
                result.Skipped);
        }
    }

    public Task SyncCatalogBackgroundAsync(Guid storeId, CancellationToken cancellationToken = default)
        => SyncCatalogCoreAsync(storeId, cancellationToken);

    public async Task<WooCommerceOrderSyncResult> SyncOrdersAsync(Guid storeId, CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);
        return await SyncOrdersCoreAsync(storeId, cancellationToken);
    }

    public Task SyncOrdersBackgroundAsync(Guid storeId, CancellationToken cancellationToken = default)
        => SyncOrdersCoreAsync(storeId, cancellationToken);

    public async Task<int> SyncAllActiveStoreOrdersAsync(CancellationToken cancellationToken = default)
    {
        var storeIds = await _db.WooCommerceStoreConnections.AsNoTracking()
            .Where(c => c.IsActive)
            .Select(c => c.StoreId)
            .ToListAsync(cancellationToken);

        var synced = 0;
        foreach (var storeId in storeIds)
        {
            try
            {
                var connection = await _db.WooCommerceStoreConnections.AsNoTracking()
                    .FirstOrDefaultAsync(c => c.StoreId == storeId && c.IsActive, cancellationToken);
                if (connection is not null && IsSyncPaused(connection, out _))
                    continue;

                await SyncOrdersCoreAsync(storeId, cancellationToken);
                synced++;
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "WooCommerce order sync failed for store {StoreId}", storeId);
            }
        }

        return synced;
    }

    private async Task<WooCommerceOrderSyncResult> SyncOrdersCoreAsync(Guid storeId, CancellationToken cancellationToken)
    {
        var connection = await _db.WooCommerceStoreConnections
            .FirstOrDefaultAsync(c => c.StoreId == storeId && c.IsActive, cancellationToken);

        if (connection is null)
            throw new InvalidOperationException("No active WooCommerce connection for this store.");

        if (IsSyncPaused(connection, out var pausedUntil))
        {
            var message = FormatPauseMessage(pausedUntil);
            _logger.LogInformation("Skipping WooCommerce order sync for store {StoreId}: {Message}", storeId, message);
            return new WooCommerceOrderSyncResult(storeId, 0, 0, 0, 0, [message]);
        }

        var afterUtc = connection.LastOrderSyncUtc?.AddDays(-1)
            ?? DateTime.UtcNow.AddDays(-DefaultOrderLookbackDays);

        var ordersProcessed = 0;
        var salesImported = 0;
        var skippedLineItems = 0;
        var alreadyImported = 0;
        var errors = new List<string>();
        DateTime? latestOrderUtc = connection.LastOrderSyncUtc;

        try
        {
            await _client.ProcessOrdersPagesAsync(
                connection.SiteUrl,
                connection.ConsumerKey,
                connection.ConsumerSecret,
                afterUtc,
                async batch =>
                {
                    ordersProcessed += batch.Count;

                    var externalRefs = batch
                        .SelectMany(o => (o.LineItems ?? [])
                            .Select(li => WooCommerceApiClient.BuildSaleExternalRef(o.Id, li.Id)))
                        .ToList();

                    var existingRefs = externalRefs.Count == 0
                        ? new HashSet<string>(StringComparer.Ordinal)
                        : (await _db.SaleEvents.AsNoTracking()
                            .Where(s => s.StoreId == storeId && s.ExternalRef != null && externalRefs.Contains(s.ExternalRef))
                            .Select(s => s.ExternalRef!)
                            .ToListAsync(cancellationToken))
                            .ToHashSet(StringComparer.Ordinal);

                    var skus = batch
                        .SelectMany(o => o.LineItems ?? [])
                        .Select(li => ProductCodeResolver.ResolveImportCode(null, li.Sku))
                        .Where(s => !string.IsNullOrWhiteSpace(s))
                        .Select(s => s!)
                        .Distinct(StringComparer.OrdinalIgnoreCase)
                        .ToList();

                    var barcodeCodes = skus
                        .Select(BarcodeNormalizer.DigitsOnly)
                        .Where(b => b.Length >= 8)
                        .Distinct(StringComparer.Ordinal)
                        .ToList();

                    var orderCandidates = skus.Count == 0
                        ? new List<Product>()
                        : await _db.Products
                            .Where(p => p.StoreId == storeId
                                && ((p.Sku != null && skus.Contains(p.Sku))
                                    || (p.Barcode != null && barcodeCodes.Contains(p.Barcode))))
                            .ToListAsync(cancellationToken);

                    var (productsByBarcode, productsBySku, productsByStockCode, productsByNormalized) = ProductCodeResolver.BuildLookups(orderCandidates);

                    foreach (var order in batch)
                    {
                        var soldAtUtc = ParseOrderDateUtc(order.DateCreatedGmt);
                        if (soldAtUtc.HasValue && (latestOrderUtc is null || soldAtUtc > latestOrderUtc))
                            latestOrderUtc = soldAtUtc;

                        foreach (var line in order.LineItems ?? [])
                        {
                            try
                            {
                                var externalRef = WooCommerceApiClient.BuildSaleExternalRef(order.Id, line.Id);
                                if (existingRefs.Contains(externalRef))
                                {
                                    alreadyImported++;
                                    continue;
                                }

                                var importCode = ProductCodeResolver.ResolveImportCode(null, line.Sku);
                                if (string.IsNullOrWhiteSpace(importCode))
                                {
                                    skippedLineItems++;
                                    errors.Add($"Order {order.Id} line {line.Id}: missing SKU/barcode");
                                    continue;
                                }

                                if (!ProductCodeResolver.TryResolveFromLookups(importCode, productsByBarcode, productsBySku, productsByStockCode, productsByNormalized, out var product))
                                {
                                    skippedLineItems++;
                                    errors.Add($"Order {order.Id} code {importCode}: product not in catalog — sync products first");
                                    continue;
                                }

                                var qty = Math.Max(1, line.Quantity);
                                var unitPrice = ParsePrice(line.Price);
                                if (unitPrice <= 0)
                                    unitPrice = product.UnitPrice;

                                _db.SaleEvents.Add(new SaleEvent
                                {
                                    StoreId = storeId,
                                    ProductId = product.Id,
                                    Quantity = qty,
                                    UnitPrice = unitPrice,
                                    SoldAtUtc = soldAtUtc ?? DateTime.UtcNow,
                                    Source = "woocommerce",
                                    ExternalRef = externalRef
                                });

                                existingRefs.Add(externalRef);
                                salesImported++;
                            }
                            catch (Exception ex)
                            {
                                errors.Add($"Order {order.Id} line {line.Id}: {ex.Message}");
                            }
                        }
                    }

                    await _db.SaveChangesAsync(cancellationToken);
                    _logger.LogInformation(
                        "WooCommerce order sync progress for store {StoreId}: orders {Orders}, sales imported {Sales}",
                        storeId,
                        ordersProcessed,
                        salesImported);
                },
                cancellationToken);

            connection.LastOrderSyncUtc = latestOrderUtc ?? DateTime.UtcNow;
            connection.LastOrdersSynced = ordersProcessed;
            connection.LastSalesImported = salesImported;
            connection.LastOrderSyncError = errors.Count == 0 ? null : string.Join("; ", errors.Take(5));
            await _db.SaveChangesAsync(cancellationToken);

            return new WooCommerceOrderSyncResult(storeId, ordersProcessed, salesImported, skippedLineItems, alreadyImported, errors);
        }
        catch (Exception ex)
        {
            connection.LastOrderSyncError = ex.Message;
            await _db.SaveChangesAsync(cancellationToken);
            throw;
        }
    }

    private static DateTime? ParseOrderDateUtc(string? dateCreatedGmt)
    {
        if (string.IsNullOrWhiteSpace(dateCreatedGmt))
            return null;

        if (DateTime.TryParse(dateCreatedGmt, System.Globalization.CultureInfo.InvariantCulture,
                System.Globalization.DateTimeStyles.AssumeUniversal | System.Globalization.DateTimeStyles.AdjustToUniversal,
                out var parsed))
        {
            return parsed.Kind == DateTimeKind.Unspecified
                ? DateTime.SpecifyKind(parsed, DateTimeKind.Utc)
                : parsed.ToUniversalTime();
        }

        return null;
    }

    /// <summary>
    /// Builds a ProductId → WC-SYNC inventory map. Duplicate WC-SYNC lots for the same product
    /// (from past sync bugs) used to crash ToDictionary and stop the whole catalog sync.
    /// </summary>
    private async Task CollapseDuplicateWcSyncLotsForStoreAsync(Guid storeId, CancellationToken cancellationToken)
    {
        const string syncLot = "WC-SYNC";
        var productIds = await _db.Products
            .Where(p => p.StoreId == storeId)
            .Select(p => p.Id)
            .ToListAsync(cancellationToken);
        if (productIds.Count == 0)
            return;

        // Chunk to keep the IN clause manageable on large catalogs.
        var retired = 0;
        foreach (var chunk in productIds.Chunk(500))
        {
            var rows = await _db.Inventory
                .Where(i => chunk.Contains(i.ProductId) && i.LotNumber == syncLot)
                .ToListAsync(cancellationToken);

            foreach (var group in rows.GroupBy(i => i.ProductId).Where(g => g.Count() > 1))
            {
                var ordered = group
                    .OrderByDescending(i => i.Quantity)
                    .ThenBy(i => i.Id)
                    .ToList();
                var keeper = ordered[0];
                foreach (var dup in ordered.Skip(1))
                {
                    keeper.ReservedQuantity += Math.Max(0, dup.ReservedQuantity);
                    dup.Quantity = 0;
                    dup.ReservedQuantity = 0;
                    dup.LotNumber = "WC-SYNC-DUP";
                    retired++;
                }
            }
        }

        if (retired > 0)
        {
            await _db.SaveChangesAsync(cancellationToken);
            _logger.LogWarning(
                "Collapsed {Count} duplicate WC-SYNC inventory rows for store {StoreId} before catalog sync",
                retired,
                storeId);
        }
    }

    private async Task<Dictionary<Guid, InventoryItem>> LoadWcSyncInventoryByProductAsync(
        IReadOnlyList<Guid> productIds,
        CancellationToken cancellationToken)
    {
        const string syncLot = "WC-SYNC";
        if (productIds.Count == 0)
            return new Dictionary<Guid, InventoryItem>();

        var rows = await _db.Inventory
            .Where(i => productIds.Contains(i.ProductId) && i.LotNumber == syncLot)
            .ToListAsync(cancellationToken);

        var map = new Dictionary<Guid, InventoryItem>();
        foreach (var group in rows.GroupBy(i => i.ProductId))
        {
            var ordered = group
                .OrderByDescending(i => i.Quantity)
                .ThenBy(i => i.Id)
                .ToList();
            var keeper = ordered[0];
            map[keeper.ProductId] = keeper;

            foreach (var dup in ordered.Skip(1))
            {
                keeper.ReservedQuantity += Math.Max(0, dup.ReservedQuantity);
                dup.Quantity = 0;
                dup.ReservedQuantity = 0;
                dup.LotNumber = "WC-SYNC-DUP";
                _logger.LogWarning(
                    "Collapsed duplicate WC-SYNC inventory for product {ProductId}: keeping {KeepId}, retiring {DupId}",
                    keeper.ProductId,
                    keeper.Id,
                    dup.Id);
            }
        }

        return map;
    }

    private (bool CreatedProduct, bool InventoryUpdated, int SalesInferred, int StockQuantity) UpsertFromWooCommerce(
        Guid storeId,
        string expiryMetaKey,
        WooCommerceProduct wc,
        string? sku,
        string? barcodeDigits,
        Dictionary<string, Product> productsByBarcode,
        Dictionary<string, Product> productsBySku,
        Dictionary<string, Product> productsByStockCode,
        Dictionary<string, Product> productsByNormalized,
        Dictionary<Guid, InventoryItem> inventoryByProductId,
        List<Product> storeProducts,
        Guid syncRunId,
        DateTime syncTimeUtc)
    {
        var displaySku = sku ?? barcodeDigits ?? "unknown";
        var name = string.IsNullOrWhiteSpace(wc.Name) ? displaySku : wc.Name.Trim();
        var category = CatalogCategoryTaxonomy.TryCanonicalize(wc.Categories?.FirstOrDefault()?.Name)
            ?? CatalogCategoryTaxonomy.General;
        var unitPrice = ParsePrice(wc.Price);
        var imageUrl = wc.Images?.FirstOrDefault()?.Src;
        var barcode = barcodeDigits ?? BarcodeNormalizer.DigitsOnly(ParseBarcode(wc.MetaData));
        var stockQty = ResolveStockQuantity(wc);
        var parsedExpiry = ParseExpiry(wc.MetaData, expiryMetaKey)
            ?? ParseExpiryFromAttributes(wc.Attributes, expiryMetaKey);
        var hasExpiryFromSource = parsedExpiry.HasValue;
        var expiryDate = parsedExpiry
            ?? DateOnly.FromDateTime(DateTime.UtcNow.AddDays(_options.DefaultExpiryDays));

        Product? product = null;
        if (barcode.Length >= 8)
            ProductCodeResolver.TryResolveFromLookups(barcode, productsByBarcode, productsBySku, productsByStockCode, productsByNormalized, out product);
        if (product is null && !string.IsNullOrWhiteSpace(sku) && productsBySku.TryGetValue(sku, out var bySku))
            product = bySku;
        product ??= CatalogDuplicateMerger.FindExactNameMatch(storeProducts, name);

        var createdProduct = false;
        if (product is null)
        {
            createdProduct = true;
            product = new Product
            {
                StoreId = storeId,
                Sku = sku,
                Barcode = barcode.Length >= 8 ? barcode : null,
                Name = name,
                DisplayName = ProductDisplayNameCleaner.Clean(name).DisplayName,
                Category = category,
                UnitPrice = unitPrice,
                ImageUrl = imageUrl,
                IsActive = true
            };
            ProductCodeResolver.EnsureSku(product, sku);
            _db.Products.Add(product);
            storeProducts.Add(product);

            if (!string.IsNullOrWhiteSpace(product.Barcode))
            {
                foreach (var key in BarcodeNormalizer.MatchKeys(product.Barcode))
                    productsByBarcode.TryAdd(key, product);
            }

            if (!string.IsNullOrWhiteSpace(product.Sku))
                productsBySku[product.Sku] = product;
        }
        else
        {
            product.Name = name;
            product.DisplayName = ProductDisplayNameCleaner.Clean(name).DisplayName;
            // Do not overwrite Category on existing products — owner/Excel taxonomy is source of truth.
            product.UnitPrice = unitPrice;
            if (barcode.Length >= 8)
                product.Barcode = barcode;
            ProductCodeResolver.EnsureSku(product, sku);
            // Keep owner-uploaded Azure product images; don't overwrite with WooCommerce URLs.
            if (!string.IsNullOrWhiteSpace(imageUrl) && !IsOwnerUploadedProductImage(product.ImageUrl))
                product.ImageUrl = imageUrl;
            product.IsActive = true;
        }

        var salesInferred = 0;

        const string syncLot = "WC-SYNC";
        if (!inventoryByProductId.TryGetValue(product.Id, out var inventory))
        {
            var discount = hasExpiryFromSource ? ResolveDiscount(expiryDate) : 0m;
            inventory = new InventoryItem
            {
                ProductId = product.Id,
                Quantity = stockQty,
                LastReportedStockQuantity = stockQty,
                ReservedQuantity = 0,
                ExpiryDate = expiryDate,
                LotNumber = syncLot,
                DiscountPercent = discount,
                DiscountedUnitPrice = unitPrice * (1m - discount / 100m),
                NeedsOwnerExpiry = !hasExpiryFromSource,
                IsManualExpiryOverride = false
            };
            _db.Inventory.Add(inventory);
            inventoryByProductId[product.Id] = inventory;
        }
        else
        {
            if (inventory.LastReportedStockQuantity is int baseline && stockQty < baseline)
            {
                var soldUnits = baseline - stockQty;
                _db.SaleEvents.Add(new SaleEvent
                {
                    StoreId = storeId,
                    ProductId = product.Id,
                    Quantity = soldUnits,
                    UnitPrice = product.UnitPrice,
                    SoldAtUtc = syncTimeUtc,
                    Source = "wc-stock-delta",
                    ExternalRef = WooCommerceStockDelta.BuildExternalRef(product.Id, syncRunId)
                });
                salesInferred = soldUnits;
            }

            inventory.Quantity = stockQty;
            inventory.LastReportedStockQuantity = stockQty;
            if (hasExpiryFromSource && !inventory.IsManualExpiryOverride)
            {
                inventory.ExpiryDate = expiryDate;
                inventory.NeedsOwnerExpiry = false;
                if (!inventory.IsManualDiscountOverride)
                {
                    var discount = ResolveDiscount(expiryDate);
                    inventory.DiscountPercent = discount;
                    inventory.DiscountedUnitPrice = product.UnitPrice * (1m - discount / 100m);
                }
            }
            else if (!hasExpiryFromSource && !inventory.IsManualExpiryOverride)
            {
                inventory.NeedsOwnerExpiry = true;
            }
        }

        return (createdProduct, true, salesInferred, stockQty);
    }

    private static int ResolveStockQuantity(WooCommerceProduct wc)
    {
        // Prefer the numeric quantity when WooCommerce manages stock (including drafts).
        if (wc.StockQuantity.HasValue)
            return Math.Max(0, wc.StockQuantity.Value);

        // When stock isn't managed numerically, WC often only sends stock_status.
        // Map that so "In stock" products don't land as 0 / Out in our catalog.
        if (string.Equals(wc.StockStatus, "instock", StringComparison.OrdinalIgnoreCase) ||
            string.Equals(wc.StockStatus, "onbackorder", StringComparison.OrdinalIgnoreCase))
            return 1;

        return 0;
    }

    private static decimal ParsePrice(string? price) =>
        decimal.TryParse(price, System.Globalization.NumberStyles.Number, System.Globalization.CultureInfo.InvariantCulture, out var p)
            ? p
            : 0m;

    private static string? ParseBarcode(List<WooCommerceMeta>? meta)
    {
        if (meta is null)
            return null;

        string[] keys =
        [
            "ean", "EAN", "barcode", "_barcode", "_ean", "_alg_ean", "hwp_product_gtin",
            "_wpm_gtin_code", "gtin", "_gtin", "upc", "_upc"
        ];

        foreach (var key in keys)
        {
            var entry = meta.FirstOrDefault(m =>
                string.Equals(m.Key, key, StringComparison.OrdinalIgnoreCase));
            if (entry is null)
                continue;

            var raw = entry.Value.ValueKind switch
            {
                JsonValueKind.String => entry.Value.GetString(),
                _ => entry.Value.ToString()
            };

            var digits = BarcodeNormalizer.DigitsOnly(raw);
            if (digits.Length >= 8)
                return digits;
        }

        return null;
    }

    private static DateOnly? ParseExpiry(List<WooCommerceMeta>? meta, string expiryMetaKey)
    {
        if (meta is null || string.IsNullOrWhiteSpace(expiryMetaKey))
            return null;

        var entry = meta.FirstOrDefault(m =>
            string.Equals(m.Key, expiryMetaKey, StringComparison.OrdinalIgnoreCase));

        if (entry is null)
            return null;

        var raw = entry.Value.ValueKind switch
        {
            JsonValueKind.String => entry.Value.GetString(),
            _ => entry.Value.ToString()
        };

        if (string.IsNullOrWhiteSpace(raw))
            return null;

        return DateOnly.TryParse(raw, out var d) ? d : null;
    }

    private static DateOnly? ParseExpiryFromAttributes(List<WooCommerceAttribute>? attributes, string expiryMetaKey)
    {
        if (attributes is null || string.IsNullOrWhiteSpace(expiryMetaKey))
            return null;

        var entry = attributes.FirstOrDefault(a =>
            string.Equals(a.Name, expiryMetaKey, StringComparison.OrdinalIgnoreCase));

        var raw = entry?.Options?.FirstOrDefault();
        if (string.IsNullOrWhiteSpace(raw))
            return null;

        return DateOnly.TryParse(raw, out var d) ? d : null;
    }

    private static decimal ResolveDiscount(DateOnly expiryDate)
    {
        var daysLeft = expiryDate.DayNumber - DateOnly.FromDateTime(DateTime.UtcNow).DayNumber;
        if (daysLeft <= 1) return 50m;
        if (daysLeft <= 3) return 30m;
        if (daysLeft <= 7) return 15m;
        return 0m;
    }

    public async Task<WooCommerceProductImagePushResult> PushProductImageAsync(
        Guid storeId,
        Guid productId,
        string imageUrl,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(imageUrl))
            return new WooCommerceProductImagePushResult(false, false, "Image URL is required.");

        var connection = await _db.WooCommerceStoreConnections.AsNoTracking()
            .FirstOrDefaultAsync(c => c.StoreId == storeId && c.IsActive, cancellationToken);

        if (connection is null)
            return new WooCommerceProductImagePushResult(
                false,
                false,
                "Photo saved in NoWasteMart. WooCommerce is not connected for this store.");

        var product = await _db.Products.AsNoTracking()
            .FirstOrDefaultAsync(p => p.Id == productId && p.StoreId == storeId && p.IsActive, cancellationToken);

        if (product is null)
            return new WooCommerceProductImagePushResult(false, false, "Product not found.");

        var lookupCodes = new List<string>();
        if (!string.IsNullOrWhiteSpace(product.Sku))
            lookupCodes.Add(product.Sku.Trim());
        if (!string.IsNullOrWhiteSpace(product.Barcode))
        {
            var barcode = product.Barcode.Trim();
            if (!lookupCodes.Contains(barcode, StringComparer.OrdinalIgnoreCase))
                lookupCodes.Add(barcode);
        }

        if (lookupCodes.Count == 0)
            return new WooCommerceProductImagePushResult(
                true,
                false,
                "Photo saved in NoWasteMart, but this product has no SKU/barcode to match in WooCommerce.");

        try
        {
            WooCommerceProduct? wcProduct = null;
            string? matchedCode = null;
            foreach (var code in lookupCodes)
            {
                var matches = await _client.FindProductsBySkuAsync(
                    connection.SiteUrl,
                    connection.ConsumerKey,
                    connection.ConsumerSecret,
                    code,
                    cancellationToken);
                if (matches.Count > 0)
                {
                    wcProduct = matches[0];
                    matchedCode = code;
                    break;
                }
            }

            if (wcProduct is null)
                return new WooCommerceProductImagePushResult(
                    true,
                    false,
                    "Photo saved in NoWasteMart. No matching WooCommerce product found by SKU/barcode.");

            await _client.UpdateProductFeaturedImageAsync(
                connection.SiteUrl,
                connection.ConsumerKey,
                connection.ConsumerSecret,
                wcProduct.Id,
                imageUrl.Trim(),
                cancellationToken);

            _logger.LogInformation(
                "Pushed product image to WooCommerce product {WooProductId} (matched {Code}) for store {StoreId}",
                wcProduct.Id,
                matchedCode,
                storeId);

            return new WooCommerceProductImagePushResult(
                true,
                true,
                "Photo saved in NoWasteMart and updated on WooCommerce.");
        }
        catch (Exception ex)
        {
            _logger.LogWarning(
                ex,
                "Failed to push product image to WooCommerce for store {StoreId} product {ProductId}",
                storeId,
                productId);

            return new WooCommerceProductImagePushResult(
                true,
                false,
                $"Photo saved in NoWasteMart, but WooCommerce update failed: {ex.Message}");
        }
    }

    public async Task<DateTime?> PauseSyncForMinutesAsync(Guid storeId, int minutes, CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);

        var connection = await _db.WooCommerceStoreConnections
            .FirstOrDefaultAsync(c => c.StoreId == storeId && c.IsActive, cancellationToken);

        if (connection is null)
            return null;

        minutes = Math.Clamp(minutes, 1, 24 * 60);
        var until = DateTime.UtcNow.AddMinutes(minutes);
        connection.SyncPausedUntilUtc = until;
        await _db.SaveChangesAsync(cancellationToken);

        _logger.LogInformation(
            "WooCommerce sync paused for store {StoreId} until {PausedUntilUtc:u}",
            storeId,
            until);

        return until;
    }

    private static bool IsSyncPaused(WooCommerceStoreConnection connection, out DateTime pausedUntilUtc)
    {
        pausedUntilUtc = default;
        if (connection.SyncPausedUntilUtc is not DateTime until || until <= DateTime.UtcNow)
            return false;

        pausedUntilUtc = until;
        return true;
    }

    private static string FormatPauseMessage(DateTime pausedUntilUtc) =>
        $"WooCommerce sync is paused until {pausedUntilUtc:u} UTC while you update POS after restocking.";

    private static bool IsOwnerUploadedProductImage(string? imageUrl) =>
        !string.IsNullOrWhiteSpace(imageUrl) &&
        imageUrl.Contains("/product-images/", StringComparison.OrdinalIgnoreCase);

    private static WooCommerceConnectionDto Map(WooCommerceStoreConnection connection) =>
        new(
            connection.StoreId,
            connection.SiteUrl,
            connection.IsActive,
            connection.LastCatalogSyncUtc,
            connection.LastProductsSynced,
            connection.LastSyncError,
            connection.LastOrderSyncUtc,
            connection.LastOrdersSynced,
            connection.LastSalesImported,
            connection.LastOrderSyncError,
            connection.SyncPausedUntilUtc);
}

public sealed class WooCommerceOptions
{
    public const string SectionName = "WooCommerce";

    public string DefaultExpiryMetaKey { get; set; } = "expiry_date";
    public int DefaultExpiryDays { get; set; } = 90;
    public WooCommerceBootstrapOptions Bootstrap { get; set; } = new();
}

public sealed class WooCommerceBootstrapOptions
{
    public bool Enabled { get; set; }
    public string? SiteUrl { get; set; }
    public string? ConsumerKey { get; set; }
    public string? ConsumerSecret { get; set; }
    public string? ExpiryMetaKey { get; set; }
    public string? StoreCode { get; set; }
    public string? StoreName { get; set; }
    public string? OwnerEmail { get; set; }
    public string? OwnerPassword { get; set; }
    public string? OwnerFullName { get; set; }
    public bool RunSyncOnStartup { get; set; } = true;
}
