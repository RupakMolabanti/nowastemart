using Microsoft.EntityFrameworkCore;
using Supermarket.Application.Common;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Application.Common.Models;
using Supermarket.Application.Customer.Interfaces;
using Supermarket.Application.Customer.Models;
using Supermarket.Application.Inventory;
using Supermarket.Infrastructure.Persistence.FullTextSearch;
using Supermarket.Infrastructure.Stores;

namespace Supermarket.Infrastructure.Customer;

public sealed class CustomerCatalogService : ICustomerCatalogService
{
    private readonly IApplicationDbContext _db;
    private readonly IAiChatClient _ai;
    private readonly INutritionLookupService _nutrition;

    public CustomerCatalogService(IApplicationDbContext db, IAiChatClient ai, INutritionLookupService nutrition)
    {
        _db = db;
        _ai = ai;
        _nutrition = nutrition;
    }

    public async Task<PagedResult<DiscountProductDto>> GetHomeDiscountsAsync(int page, int pageSize, CancellationToken cancellationToken = default)
    {
        return await PageGroupedOffersAsync(
            InStockForCustomers(_db.Inventory.AsNoTracking(), includeDamaged: false),
            page,
            pageSize,
            cancellationToken);
    }

    public async Task<PagedResult<DiscountProductDto>> GetDealsAsync(int page, int pageSize, CancellationToken cancellationToken = default)
    {
        return await PageGroupedOffersAsync(
            InStockForCustomers(_db.Inventory.AsNoTracking(), includeDamaged: false)
                .Where(i => i.DiscountPercent > 0),
            page,
            pageSize,
            cancellationToken);
    }

    public async Task<PagedResult<DiscountProductDto>> GetImperfectSaleAsync(int page, int pageSize, CancellationToken cancellationToken = default)
    {
        return await PageGroupedOffersAsync(
            InStockForCustomers(_db.Inventory.AsNoTracking(), includeDamaged: true).Where(i => i.IsDamaged),
            page,
            pageSize,
            cancellationToken);
    }

    public async Task<PagedResult<DiscountProductDto>> GetStoreProductsAsync(
        Guid storeId,
        int page,
        int pageSize,
        IReadOnlyList<Guid>? productIds = null,
        string? query = null,
        CancellationToken cancellationToken = default)
    {
        var storeExists = await _db.Stores.AsNoTracking()
            .AnyAsync(s => s.Id == storeId && s.IsActive, cancellationToken);
        if (!storeExists)
            return PagedResult<DiscountProductDto>.Create([], Math.Max(1, page), Math.Clamp(pageSize, 1, 100), 0);

        // Banner / deep-link product lists: show the linked catalog products even when out of stock.
        if (productIds is { Count: > 0 })
        {
            var ids = productIds.Where(id => id != Guid.Empty).Distinct().ToList();
            if (ids.Count == 0)
                return PagedResult<DiscountProductDto>.Create([], Math.Max(1, page), Math.Clamp(pageSize, 1, 100), 0);

            IQueryable<Domain.Entities.Product> linkedProducts = _db.Products.AsNoTracking()
                .Where(p => p.StoreId == storeId && p.IsActive && ids.Contains(p.Id));

            var term = (query ?? string.Empty).Trim();
            if (term.Length >= 2)
            {
                var like = $"%{term.Replace("\\", "\\\\").Replace("%", "\\%").Replace("_", "\\_")}%";
                linkedProducts = linkedProducts.Where(p =>
                    EF.Functions.ILike(p.Name, like)
                    || EF.Functions.ILike(p.Category, like)
                    || (p.Barcode != null && EF.Functions.ILike(p.Barcode, like)));
            }

            return await PageProductOffersAsync(linkedProducts, page, pageSize, cancellationToken);
        }

        var inventoryQuery = InStockForCustomers(_db.Inventory.AsNoTracking(), includeDamaged: true)
            .Where(i => i.Product.StoreId == storeId);

        var searchTerm = (query ?? string.Empty).Trim();
        if (searchTerm.Length >= 2)
        {
            var like = $"%{searchTerm.Replace("\\", "\\\\").Replace("%", "\\%").Replace("_", "\\_")}%";
            inventoryQuery = inventoryQuery.Where(i =>
                EF.Functions.ILike(i.Product.Name, like)
                || EF.Functions.ILike(i.Product.Category, like)
                || (i.Product.Barcode != null && EF.Functions.ILike(i.Product.Barcode, like)));
        }

        return await PageGroupedOffersAsync(inventoryQuery, page, pageSize, cancellationToken);
    }

    public async Task<PagedResult<DiscountProductDto>> SearchProductsAsync(
        string query,
        int page,
        int pageSize,
        string? category = null,
        CancellationToken cancellationToken = default)
    {
        var take = Math.Clamp(pageSize, 1, 100);
        var trimmed = (query ?? string.Empty).Trim();
        var categoryFilter = (category ?? string.Empty).Trim();
        var browsingCategory = !string.IsNullOrWhiteSpace(categoryFilter);

        IQueryable<Domain.Entities.Product> products = _db.Products.AsNoTracking()
            .Where(p => p.IsActive && p.Store.IsActive);

        if (browsingCategory)
        {
            // Browse by stored taxonomy path only: exact "Parent / Sub" or parent department
            // ("Parent" / "Parent / …"). Do not fold legacy free-text via NormalizeParent —
            // that mixed unmapped POS categories into Excel-mapped departments.
            var categoryRows = await products
                .Where(p => p.Category != "")
                .Select(p => new { p.Id, p.Category })
                .ToListAsync(cancellationToken);

            var isParent = CatalogCategoryTaxonomy.Groups.Any(g =>
                string.Equals(g.Name, categoryFilter, StringComparison.OrdinalIgnoreCase));

            List<Guid> matchedIds;
            if (isParent)
            {
                var prefix = categoryFilter + CatalogCategoryTaxonomy.Separator;
                matchedIds = categoryRows
                    .Where(r =>
                        string.Equals(r.Category, categoryFilter, StringComparison.OrdinalIgnoreCase)
                        || r.Category.StartsWith(prefix, StringComparison.OrdinalIgnoreCase))
                    .Select(r => r.Id)
                    .Distinct()
                    .ToList();
            }
            else
            {
                matchedIds = categoryRows
                    .Where(r => string.Equals(r.Category, categoryFilter, StringComparison.OrdinalIgnoreCase))
                    .Select(r => r.Id)
                    .Distinct()
                    .ToList();
            }

            if (matchedIds.Count == 0)
                return PagedResult<DiscountProductDto>.Create([], Math.Max(1, page), take, 0);

            products = products.Where(p => matchedIds.Contains(p.Id));
        }

        // Category browse should match tile counts: only offer in-stock rows.
        if (browsingCategory)
        {
            products = products.Where(p =>
                p.InventoryItems.Any(i => i.Quantity > i.ReservedQuantity));
        }

        if (!string.IsNullOrWhiteSpace(trimmed))
        {
            var barcodeDigits = BarcodeNormalizer.DigitsOnly(trimmed);
            if (barcodeDigits.Length >= 8)
            {
                var keys = BarcodeNormalizer.MatchKeys(trimmed).ToHashSet(StringComparer.Ordinal);
                var matches = await _db.Products.AsNoTracking()
                    .Where(p => p.IsActive && p.Barcode != null)
                    .Select(p => new { p.Id, p.Barcode })
                    .ToListAsync(cancellationToken);

                var matchedIds = matches
                    .Where(p => keys.Contains(p.Barcode!.Trim()) || keys.Contains(BarcodeNormalizer.DigitsOnly(p.Barcode)))
                    .Select(p => p.Id)
                    .ToList();

                if (matchedIds.Count == 0)
                    return PagedResult<DiscountProductDto>.Create([], Math.Max(1, page), take, 0);

                products = products.Where(p => matchedIds.Contains(p.Id));
            }
            else
            {
                products = products.WhereMatchesSearch(trimmed);
            }
        }
        else if (!browsingCategory)
        {
            return PagedResult<DiscountProductDto>.Create([], Math.Max(1, page), take, 0);
        }

        return await PageProductOffersAsync(products, page, pageSize, cancellationToken);
    }

    public async Task<IReadOnlyList<CategoryDto>> GetCategoriesAsync(CancellationToken cancellationToken = default)
    {
        var rows = await InStockForCustomers(
                _db.Inventory.AsNoTracking().Include(i => i.Product).ThenInclude(p => p.Store),
                includeDamaged: true)
            .Where(i => i.Product.Category != "")
            .GroupBy(i => i.Product.Category)
            .Select(g => new { Name = g.Key, Count = g.Count() })
            .ToListAsync(cancellationToken);

        return rows
            .Select(r =>
            {
                var name = (r.Name ?? string.Empty).Trim();
                if (!CatalogCategoryTaxonomy.IsKnownParent(name))
                    return (Parent: (string?)null, r.Count);

                var canon = CatalogCategoryTaxonomy.Groups
                    .First(g => string.Equals(g.Name, name, StringComparison.OrdinalIgnoreCase))
                    .Name;
                return (Parent: (string?)canon, r.Count);
            })
            .Where(x => x.Parent is not null)
            .GroupBy(x => x.Parent!, StringComparer.OrdinalIgnoreCase)
            .Select(g => new CategoryDto(g.First().Parent!, g.Sum(x => x.Count)))
            .OrderByDescending(c => c.OfferCount)
            .ThenBy(c => c.Name)
            .ToList();
    }

    public async Task<ProductDetailsDto?> GetProductDetailsAsync(Guid productId, CancellationToken cancellationToken = default)
    {
        var product = await _db.Products.AsNoTracking()
            .FirstOrDefaultAsync(p => p.Id == productId, cancellationToken);
        if (product is null) return null;

        // Banner / deep links can still point at a deactivated or merged catalog row.
        // Prefer an active replacement in the same store (same barcode/SKU) when available.
        if (!product.IsActive)
        {
            Domain.Entities.Product? replacement = null;
            var barcode = (product.Barcode ?? string.Empty).Trim();
            if (barcode.Length >= 8)
            {
                replacement = await _db.Products.AsNoTracking()
                    .Where(p => p.StoreId == product.StoreId && p.IsActive && p.Barcode != null && p.Barcode == barcode)
                    .OrderByDescending(p => p.UpdatedAtUtc ?? p.CreatedAtUtc)
                    .FirstOrDefaultAsync(cancellationToken);
            }

            if (replacement is null)
            {
                var sku = (product.Sku ?? string.Empty).Trim();
                if (!string.IsNullOrWhiteSpace(sku))
                {
                    replacement = await _db.Products.AsNoTracking()
                        .Where(p => p.StoreId == product.StoreId && p.IsActive && p.Sku != null && p.Sku == sku)
                        .OrderByDescending(p => p.UpdatedAtUtc ?? p.CreatedAtUtc)
                        .FirstOrDefaultAsync(cancellationToken);
                }
            }

            if (replacement is null) return null;
            product = replacement;
        }

        // Include zero-stock rows so the app can show an explicit out-of-stock state.
        var offers = await _db.Inventory
            .AsNoTracking()
            .Include(i => i.Product).ThenInclude(p => p.Store)
            .Where(i => i.ProductId == product.Id)
            .OrderByDescending(i => i.Quantity > i.ReservedQuantity)
            .ThenByDescending(i => i.IsDamaged)
            .ThenByDescending(i => i.DiscountPercent)
            .ThenBy(i => i.ExpiryDate)
            .Select(MapOffer())
            .ToListAsync(cancellationToken);

        string? nutritionSummary = null;
        if (!string.IsNullOrWhiteSpace(product.Barcode))
            nutritionSummary = await _nutrition.GetSummaryByBarcodeAsync(product.Barcode, cancellationToken);

        return new ProductDetailsDto(
            product.Id,
            product.Name,
            product.Description,
            product.Category,
            product.UnitPrice,
            product.ImageUrl,
            product.Barcode,
            product.Sku,
            nutritionSummary,
            offers);
    }

    public async Task<IReadOnlyList<StoreDto>> GetNearbyStoresAsync(double latitude, double longitude, double radiusKm, CancellationToken cancellationToken = default)
    {
        var stores = await _db.Stores.AsNoTracking()
            .Where(s => s.IsActive && s.Latitude != null && s.Longitude != null)
            .ToListAsync(cancellationToken);

        return stores.Select(s =>
            {
                var d = Haversine(latitude, longitude, s.Latitude!.Value, s.Longitude!.Value);
                return MapStore(s, d);
            })
            .Where(s => s.DistanceKm <= radiusKm)
            .OrderBy(s => s.DistanceKm)
            .ToList();
    }

    public async Task<IReadOnlyList<StoreDto>> SearchStoresAsync(string query, CancellationToken cancellationToken = default)
    {
        var term = (query ?? string.Empty).Trim().ToLowerInvariant();
        var storesQuery = _db.Stores.AsNoTracking().Where(s => s.IsActive);

        if (!string.IsNullOrWhiteSpace(term))
        {
            storesQuery = storesQuery.Where(s =>
                s.Name.ToLower().Contains(term)
                || (s.City != null && s.City.ToLower().Contains(term))
                || (s.AddressLine1 != null && s.AddressLine1.ToLower().Contains(term))
                || (s.PostalCode != null && s.PostalCode.ToLower().Contains(term)));
        }

        var stores = await storesQuery
            .OrderBy(s => s.Name)
            .Take(50)
            .ToListAsync(cancellationToken);

        return stores.Select(s => MapStore(s, null)).ToList();
    }

    public async Task<SuggestResultDto> SuggestAsync(
        string query,
        string mode,
        int limit,
        Guid? storeId = null,
        CancellationToken cancellationToken = default)
    {
        var take = Math.Clamp(limit, 1, 12);
        var term = (query ?? string.Empty).Trim();
        if (term.Length < 2)
            return new SuggestResultDto([], []);

        var modeNorm = (mode ?? "products").Trim().ToLowerInvariant();
        if (modeNorm is "stores" or "store")
        {
            var stores = await SearchStoresAsync(term, cancellationToken);
            return new SuggestResultDto(
                [],
                stores.Take(take).Select(s => new SuggestStoreDto(s.StoreId, s.Name, s.City)).ToList());
        }

        var productsQuery = _db.Products.AsNoTracking()
            .Where(p => p.IsActive && p.Store.IsActive);
        if (storeId is Guid scopedStoreId)
            productsQuery = productsQuery.Where(p => p.StoreId == scopedStoreId);

        var barcodeDigits = BarcodeNormalizer.DigitsOnly(term);
        if (barcodeDigits.Length >= 8)
        {
            var keys = BarcodeNormalizer.MatchKeys(term).ToHashSet(StringComparer.Ordinal);
            var barcodeQuery = _db.Products.AsNoTracking()
                .Where(p => p.IsActive && p.Barcode != null && p.Store.IsActive);
            if (storeId is Guid barcodeStoreId)
                barcodeQuery = barcodeQuery.Where(p => p.StoreId == barcodeStoreId);

            var matches = await barcodeQuery
                .Select(p => new { p.Id, p.Name, p.Category, p.Barcode, p.StoreId, StoreName = p.Store.Name })
                .ToListAsync(cancellationToken);

            var products = matches
                .Where(p => keys.Contains(p.Barcode!.Trim()) || keys.Contains(BarcodeNormalizer.DigitsOnly(p.Barcode)))
                .Take(take)
                .Select(p => new SuggestProductDto(p.Id, p.Name, p.Category, p.Barcode, p.StoreId, p.StoreName))
                .ToList();
            return new SuggestResultDto(products, []);
        }

        // Typeahead needs substring/prefix match; FTS only hits whole words (so "aa" never suggests "Atta").
        var likeContains = $"%{EscapeLikePattern(term)}%";
        var lower = term.ToLowerInvariant();

        var rows = await productsQuery
            .Where(p =>
                EF.Functions.ILike(p.Name, likeContains)
                || EF.Functions.ILike(p.Category, likeContains)
                || (p.Barcode != null && EF.Functions.ILike(p.Barcode, likeContains)))
            .OrderByDescending(p => p.Name.ToLower().StartsWith(lower))
            .ThenBy(p => p.Name)
            .Take(take)
            .Select(p => new SuggestProductDto(p.Id, p.Name, p.Category, p.Barcode, p.StoreId, p.Store.Name))
            .ToListAsync(cancellationToken);

        return new SuggestResultDto(rows, []);
    }

    public async Task<StoreDto?> GetStoreDetailsAsync(Guid storeId, CancellationToken cancellationToken = default)
    {
        var store = await _db.Stores.AsNoTracking()
            .FirstOrDefaultAsync(s => s.Id == storeId && s.IsActive, cancellationToken);
        return store is null ? null : MapStore(store, null);
    }

    public async Task<AiChatResponse> AskAssistantAsync(string message, CancellationToken cancellationToken = default)
    {
        var normalized = (message ?? string.Empty).Trim();
        var searchTerm = ExtractSearchTerm(normalized);

        var candidates = await InStockForCustomers(_db.Inventory.AsNoTracking().Include(i => i.Product).ThenInclude(p => p.Store), includeDamaged: true)
            .Where(i => string.IsNullOrWhiteSpace(searchTerm) || i.Product.Name.ToLower().Contains(searchTerm.ToLower()) || i.Product.Category.ToLower().Contains(searchTerm.ToLower()))
            .OrderByDescending(i => i.IsDamaged)
            .ThenByDescending(i => i.DiscountPercent)
            .ThenBy(i => i.ExpiryDate)
            .Take(10)
            .Select(MapOffer())
            .ToListAsync(cancellationToken);

        var topOffers = candidates.Take(5).ToList();
        var nutritionHint = ResolveNutritionHint(normalized, topOffers);
        string? nutritionNote = nutritionHint;

        var barcodeForLookup = topOffers
            .Select(o => o.Barcode)
            .FirstOrDefault(b => !string.IsNullOrWhiteSpace(b));

        if (!string.IsNullOrWhiteSpace(barcodeForLookup))
        {
            var offSummary = await _nutrition.GetSummaryByBarcodeAsync(barcodeForLookup!, cancellationToken);
            if (!string.IsNullOrWhiteSpace(offSummary))
                nutritionNote = string.IsNullOrWhiteSpace(nutritionNote)
                    ? offSummary
                    : $"{nutritionNote} {offSummary}";
        }

        var context = new AiAssistantContext(normalized, topOffers, nutritionHint);
        var reply = await _ai.GenerateReplyAsync(context, cancellationToken);

        return new AiChatResponse(reply, topOffers, nutritionNote);
    }

    private static IQueryable<Domain.Entities.InventoryItem> InStockForCustomers(
        IQueryable<Domain.Entities.InventoryItem> query,
        bool includeDamaged)
    {
        query = query.Where(i =>
            i.Product.IsActive
            && i.Product.Store.IsActive
            && i.Quantity > i.ReservedQuantity);
        if (!includeDamaged)
            query = query.Where(i => !i.IsDamaged);
        return query;
    }

    private async Task<PagedResult<DiscountProductDto>> PageProductOffersAsync(
        IQueryable<Domain.Entities.Product> products,
        int page,
        int pageSize,
        CancellationToken cancellationToken)
    {
        var skip = Math.Max(0, (Math.Max(1, page) - 1) * Math.Clamp(pageSize, 1, 100));
        var take = Math.Clamp(pageSize, 1, 100);

        var aggregated = products.Select(p => new
        {
            ProductId = p.Id,
            DiscountPercent = p.InventoryItems.Max(i => (decimal?)i.DiscountPercent) ?? 0,
            DiscountedPrice = p.InventoryItems.Min(i => (decimal?)i.DiscountedUnitPrice),
            ExpiryDate = p.InventoryItems.Min(i => (DateOnly?)i.ExpiryDate),
            LatestExpiryDate = p.InventoryItems.Max(i => (DateOnly?)i.ExpiryDate),
            AvailableQuantity = p.InventoryItems.Sum(i => (int?)(i.Quantity - i.ReservedQuantity)) ?? 0,
        });

        var total = await aggregated.CountAsync(cancellationToken);
        var pageRows = await aggregated
            .OrderByDescending(x => x.AvailableQuantity > 0)
            .ThenByDescending(x => x.DiscountPercent)
            .ThenBy(x => x.ExpiryDate ?? DateOnly.MaxValue)
            .Skip(skip)
            .Take(take)
            .ToListAsync(cancellationToken);

        if (pageRows.Count == 0)
            return PagedResult<DiscountProductDto>.Create([], Math.Max(1, page), take, total);

        var ids = pageRows.Select(x => x.ProductId).ToList();
        var productRows = await _db.Products.AsNoTracking()
            .Include(p => p.Store)
            .Where(p => ids.Contains(p.Id))
            .ToDictionaryAsync(p => p.Id, cancellationToken);

        var damagedIds = (await _db.Inventory.AsNoTracking()
                .Where(i => ids.Contains(i.ProductId) && i.IsDamaged && i.Quantity > i.ReservedQuantity)
                .Select(i => i.ProductId)
                .Distinct()
                .ToListAsync(cancellationToken))
            .ToHashSet();

        var items = new List<DiscountProductDto>(pageRows.Count);
        foreach (var row in pageRows)
        {
            if (!productRows.TryGetValue(row.ProductId, out var product))
                continue;

            var quantity = Math.Max(0, row.AvailableQuantity);
            items.Add(new DiscountProductDto(
                product.Id,
                product.Name,
                product.Category,
                product.StoreId,
                product.Store.Name,
                product.UnitPrice,
                quantity > 0 ? row.DiscountPercent : 0,
                row.DiscountedPrice ?? product.UnitPrice,
                row.ExpiryDate ?? default,
                quantity,
                damagedIds.Contains(product.Id),
                null,
                product.Barcode,
                product.Sku,
                product.ImageUrl,
                row.LatestExpiryDate));
        }

        return PagedResult<DiscountProductDto>.Create(items, Math.Max(1, page), take, total);
    }

    private async Task<PagedResult<DiscountProductDto>> PageGroupedOffersAsync(
        IQueryable<Domain.Entities.InventoryItem> source,
        int page,
        int pageSize,
        CancellationToken cancellationToken)
    {
        var skip = Math.Max(0, (Math.Max(1, page) - 1) * Math.Clamp(pageSize, 1, 100));
        var take = Math.Clamp(pageSize, 1, 100);

        var grouped = source
            .GroupBy(i => i.ProductId)
            .Select(g => new
            {
                ProductId = g.Key,
                DiscountPercent = g.Max(i => i.DiscountPercent),
                DiscountedPrice = g.Min(i => i.DiscountedUnitPrice),
                ExpiryDate = g.Min(i => i.ExpiryDate),
                LatestExpiryDate = g.Max(i => i.ExpiryDate),
                AvailableQuantity = g.Sum(i => i.Quantity - i.ReservedQuantity),
            });

        var total = await grouped.CountAsync(cancellationToken);
        var pageRows = await grouped
            .OrderByDescending(x => x.DiscountPercent)
            .ThenBy(x => x.ExpiryDate)
            .Skip(skip)
            .Take(take)
            .ToListAsync(cancellationToken);

        if (pageRows.Count == 0)
            return PagedResult<DiscountProductDto>.Create([], Math.Max(1, page), take, total);

        var ids = pageRows.Select(x => x.ProductId).ToList();
        var products = await _db.Products.AsNoTracking()
            .Include(p => p.Store)
            .Where(p => ids.Contains(p.Id))
            .ToDictionaryAsync(p => p.Id, cancellationToken);

        var damagedIds = (await source
                .Where(i => ids.Contains(i.ProductId) && i.IsDamaged)
                .Select(i => i.ProductId)
                .Distinct()
                .ToListAsync(cancellationToken))
            .ToHashSet();

        var items = new List<DiscountProductDto>(pageRows.Count);
        foreach (var row in pageRows)
        {
            if (!products.TryGetValue(row.ProductId, out var product))
                continue;

            items.Add(new DiscountProductDto(
                product.Id,
                product.Name,
                product.Category,
                product.StoreId,
                product.Store.Name,
                product.UnitPrice,
                row.DiscountPercent,
                row.DiscountedPrice,
                row.ExpiryDate,
                row.AvailableQuantity,
                damagedIds.Contains(product.Id),
                null,
                product.Barcode,
                product.Sku,
                product.ImageUrl,
                row.LatestExpiryDate));
        }

        return PagedResult<DiscountProductDto>.Create(items, Math.Max(1, page), take, total);
    }

    private static System.Linq.Expressions.Expression<Func<Domain.Entities.InventoryItem, DiscountProductDto>> MapOffer() =>
        i => new DiscountProductDto(
            i.ProductId,
            i.Product.Name,
            i.Product.Category,
            i.Product.StoreId,
            i.Product.Store.Name,
            i.Product.UnitPrice,
            i.DiscountPercent,
            i.DiscountedUnitPrice,
            i.ExpiryDate,
            i.Quantity - i.ReservedQuantity,
            i.IsDamaged,
            i.DamageNotes,
            i.Product.Barcode,
            i.Product.Sku,
            i.Product.ImageUrl,
            i.ExpiryDate);

    private static StoreDto MapStore(Domain.Entities.Store s, double? distanceKm)
    {
        var (isOpen, status, todayHours) = StoreHoursEvaluator.Evaluate(s.OpeningHoursJson, s.TimeZoneId);
        var weekly = StoreHoursEvaluator.GetWeeklyHours(s.OpeningHoursJson)
            .Select(d => new StoreDayHoursDto(d.Day, d.HoursLabel, d.IsClosed))
            .ToList();

        return new StoreDto(
            s.Id,
            s.Name,
            s.City,
            s.AddressLine1,
            s.Latitude,
            s.Longitude,
            distanceKm,
            s.PhoneNumber,
            s.Description,
            s.PostalCode,
            s.LogoUrl,
            s.DeliveryRadiusKm,
            s.PickupEnabled,
            s.StoreDeliveryEnabled,
            isOpen,
            status,
            todayHours,
            weekly);
    }

    private static string EscapeLikePattern(string value) =>
        value
            .Replace("\\", "\\\\", StringComparison.Ordinal)
            .Replace("%", "\\%", StringComparison.Ordinal)
            .Replace("_", "\\_", StringComparison.Ordinal);

    private static string ExtractSearchTerm(string query)
    {
        if (string.IsNullOrWhiteSpace(query)) return string.Empty;
        var stop = new[] { "find", "show", "cheap", "discount", "discounted", "products", "for", "me", "please" };
        return string.Join(' ', query.Split(' ', StringSplitOptions.RemoveEmptyEntries).Where(t => !stop.Contains(t.ToLowerInvariant())));
    }

    private static string? ResolveNutritionHint(string query, IReadOnlyList<DiscountProductDto> offers)
    {
        var q = query.ToLowerInvariant();
        if (q.Contains("protein")) return "Pair high-protein items with vegetables for a balanced meal.";
        if (q.Contains("low sugar") || q.Contains("diabetic")) return "Prefer low-sugar items and check labels for added sugars.";
        if (q.Contains("weight loss")) return "Prioritize high-fiber foods and lean proteins with controlled portions.";

        var cat = offers.Select(o => o.Category.ToLowerInvariant()).ToList();
        if (cat.Any(c => c.Contains("fruit") || c.Contains("vegetable"))) return "Include fresh produce to increase fiber and micronutrients.";
        return null;
    }

    private static double Haversine(double lat1, double lon1, double lat2, double lon2)
    {
        const double r = 6371.0;
        var dLat = ToRad(lat2 - lat1);
        var dLon = ToRad(lon2 - lon1);
        var a = Math.Sin(dLat / 2) * Math.Sin(dLat / 2) + Math.Cos(ToRad(lat1)) * Math.Cos(ToRad(lat2)) * Math.Sin(dLon / 2) * Math.Sin(dLon / 2);
        var c = 2 * Math.Atan2(Math.Sqrt(a), Math.Sqrt(1 - a));
        return r * c;
    }

    private static double ToRad(double deg) => deg * Math.PI / 180.0;
}