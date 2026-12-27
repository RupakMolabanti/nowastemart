using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using Supermarket.Application.Analytics.Interfaces;
using Supermarket.Application.Analytics;
using Supermarket.Application.Analytics.Models;
using Supermarket.Application.Common;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Domain.Entities;

namespace Supermarket.Infrastructure.Analytics;

public sealed class AnalyticsService : IAnalyticsService
{
    private const int DefaultRangeDays = 90;

    private static readonly TimeSpan OrderSuggestionsCacheTtl = TimeSpan.FromMinutes(10);

    private readonly IApplicationDbContext _db;
    private readonly IMemoryCache? _cache;

    public AnalyticsService(IApplicationDbContext db, IMemoryCache? cache = null)
    {
        _db = db;
        _cache = cache;
    }

    public async Task<SalesTrendResponse> GetStoreTrendsAsync(
        Guid storeId,
        DateTime? fromUtc = null,
        DateTime? toUtc = null,
        CancellationToken cancellationToken = default)
    {
        var rangeTo = toUtc ?? DateTime.UtcNow;
        var rangeFrom = fromUtc ?? rangeTo.AddDays(-DefaultRangeDays);
        if (rangeFrom > rangeTo)
            (rangeFrom, rangeTo) = (rangeTo, rangeFrom);

        var sales = await _db.SaleEvents
            .AsNoTracking()
            .Include(s => s.Product)
            .Where(s => s.StoreId == storeId && s.SoldAtUtc >= rangeFrom && s.SoldAtUtc <= rangeTo)
            .ToListAsync(cancellationToken);

        var catalogLookup = await BuildCatalogProductLookupAsync(storeId, cancellationToken);

        var totalUnits = sales.Sum(s => s.Quantity);
        var totalRevenue = sales.Sum(s => s.Quantity * s.UnitPrice);

        var topProducts = sales
            .GroupBy(s => SaleProductLabel(s, catalogLookup))
            .Select(g => new ProductTrendDto(g.Key, g.Sum(x => x.Quantity), g.Sum(x => x.Quantity * x.UnitPrice)))
            .OrderByDescending(x => x.QuantitySold)
            .Take(10)
            .ToList();

        var salesByDay = sales
            .GroupBy(s => DateOnly.FromDateTime(s.SoldAtUtc))
            .OrderBy(g => g.Key)
            .Select(g => new DailyTrendDto(g.Key, g.Sum(x => x.Quantity), g.Sum(x => x.Quantity * x.UnitPrice)))
            .ToList();

        var salesByCategory = sales
            .GroupBy(s => SaleCategoryLabel(s, catalogLookup))
            .Select(g => new CategoryTrendDto(g.Key, g.Sum(x => x.Quantity), g.Sum(x => x.Quantity * x.UnitPrice)))
            .OrderByDescending(x => x.QuantitySold)
            .Take(12)
            .ToList();

        var bySeason = sales
            .GroupBy(s => Season(s.SoldAtUtc.Month))
            .ToDictionary(g => g.Key, g => g.Sum(x => x.Quantity));

        return new SalesTrendResponse(
            storeId,
            rangeFrom,
            rangeTo,
            totalUnits,
            totalRevenue,
            topProducts,
            salesByDay,
            salesByCategory,
            bySeason);
    }

    public async Task<OrderSuggestionsResponse> GetOrderSuggestionsAsync(
        Guid storeId,
        DateTime? fromUtc = null,
        DateTime? toUtc = null,
        CancellationToken cancellationToken = default)
    {
        if (_cache is null)
            return await BuildOrderSuggestionsAsync(storeId, fromUtc, toUtc, cancellationToken);

        // Day granularity: the manager asks for whole-day ranges, so repeat visits on the same day share one result.
        var key = $"order-suggestions:{storeId:N}:{fromUtc?.Date:yyyyMMdd}:{toUtc?.Date:yyyyMMdd}";
        if (_cache.TryGetValue(key, out OrderSuggestionsResponse? cached) && cached is not null)
            return cached;

        var built = await BuildOrderSuggestionsAsync(storeId, fromUtc, toUtc, cancellationToken);
        _cache.Set(key, built, OrderSuggestionsCacheTtl);
        return built;
    }

    private async Task<OrderSuggestionsResponse> BuildOrderSuggestionsAsync(
        Guid storeId,
        DateTime? fromUtc,
        DateTime? toUtc,
        CancellationToken cancellationToken)
    {
        var rangeTo = toUtc ?? DateTime.UtcNow;
        var rangeFrom = fromUtc ?? rangeTo.AddDays(-DefaultRangeDays);
        if (rangeFrom > rangeTo)
            (rangeFrom, rangeTo) = (rangeTo, rangeFrom);

        var periodDays = Math.Max(1, (rangeTo.Date - rangeFrom.Date).Days + 1);

        var sales = await _db.SaleEvents
            .AsNoTracking()
            .Include(s => s.Product)
            .Where(s => s.StoreId == storeId && s.SoldAtUtc >= rangeFrom && s.SoldAtUtc <= rangeTo)
            .ToListAsync(cancellationToken);

        var catalogLookup = await BuildCatalogProductLookupAsync(storeId, cancellationToken);

        var stockByProductId = await _db.Inventory
            .AsNoTracking()
            .Include(i => i.Product)
            .Where(i => i.Product.StoreId == storeId && i.Product.IsActive)
            .GroupBy(i => i.ProductId)
            .Select(g => new { ProductId = g.Key, Qty = g.Sum(x => x.Quantity) })
            .ToDictionaryAsync(x => x.ProductId, x => x.Qty, cancellationToken);

        var aggregates = sales
            .GroupBy(SaleAggregateKey)
            .Select(g =>
            {
                var first = g.First();
                var productId = first.ProductId;
                var product = first.Product ?? catalogLookup.Resolve(first);
                var sku = product?.Sku ?? first.Sku;
                var barcode = product?.Barcode;
                var label = SaleProductLabel(first, catalogLookup);
                return new SaleAggregate(productId, sku, barcode, label, g.Sum(x => x.Quantity));
            })
            .ToList();

        var receiptsList = await _db.StockReceipts
            .AsNoTracking()
            .Where(r => r.StoreId == storeId && r.SupplierName != null && r.SupplierName != "")
            .ToListAsync(cancellationToken);

        var receiptsByProduct = receiptsList
            .GroupBy(r => r.ProductId)
            .ToDictionary(g => g.Key, g => g.ToList());

        var orderNow = new List<OrderSuggestionLine>();
        var skipForNow = new List<OrderSuggestionLine>();
        var soldProductIds = new HashSet<Guid>();

        foreach (var item in aggregates.OrderByDescending(x => x.UnitsSold))
        {
            if (item.ProductId is Guid pid)
                soldProductIds.Add(pid);

            var stock = item.ProductId is Guid id && stockByProductId.TryGetValue(id, out var qty) ? qty : (int?)null;
            var suggested = stock.HasValue
                ? Math.Max(0, item.UnitsSold - stock.Value)
                : item.UnitsSold;

            if (item.UnitsSold <= 0)
                continue;

            if (suggested > 0)
            {
                var reason = stock.HasValue
                    ? $"Sold {item.UnitsSold} in {periodDays} days; {stock.Value} on hand — order {suggested} to cover the next {periodDays} days."
                    : $"Sold {item.UnitsSold} in {periodDays} days — order {suggested} for the next {periodDays} days (stock not synced).";

                string? suggestedSupplier = null;
                decimal? suggestedUnitCost = null;
                string? supplierReason = null;
                if (item.ProductId is Guid productId && receiptsByProduct.TryGetValue(productId, out var receipts))
                {
                    var supplierHint = SupplierSuggestionHelper.Resolve(receipts);
                    if (supplierHint is not null)
                    {
                        suggestedSupplier = supplierHint.SupplierName;
                        suggestedUnitCost = supplierHint.AvgUnitCost;
                        supplierReason = supplierHint.Reason;
                    }
                }

                orderNow.Add(new OrderSuggestionLine(
                    item.Label,
                    item.Sku,
                    item.UnitsSold,
                    stock,
                    suggested,
                    reason,
                    item.Barcode,
                    suggestedSupplier,
                    suggestedUnitCost,
                    supplierReason));
            }
            else
            {
                skipForNow.Add(new OrderSuggestionLine(
                    item.Label,
                    item.Sku,
                    item.UnitsSold,
                    stock,
                    0,
                    $"Sold {item.UnitsSold} in {periodDays} days but {stock ?? 0} on hand already covers demand.",
                    item.Barcode));
            }
        }

        var zeroSaleWithStock = stockByProductId
            .Where(kv => !soldProductIds.Contains(kv.Key))
            .OrderByDescending(kv => kv.Value)
            .Take(25)
            .ToList();

        if (zeroSaleWithStock.Count > 0)
        {
            var productNames = await _db.Products
                .AsNoTracking()
                .Where(p => p.StoreId == storeId && zeroSaleWithStock.Select(z => z.Key).Contains(p.Id))
                .ToDictionaryAsync(p => p.Id, p => p, cancellationToken);

            foreach (var (productId, qty) in zeroSaleWithStock)
            {
                if (!productNames.TryGetValue(productId, out var product))
                    continue;

                skipForNow.Add(new OrderSuggestionLine(
                    product.Name,
                    product.Sku,
                    0,
                    qty,
                    0,
                    $"No sales in the last {periodDays} days; {qty} still on hand — skip ordering for now.",
                    product.Barcode));
            }
        }

        var summary = orderNow.Count == 0 && skipForNow.Count == 0
            ? $"No sales data in the last {periodDays} days — upload sales or widen the date range."
            : $"Based on the last {periodDays} days: {orderNow.Count} product(s) to reorder, {skipForNow.Count} to skip for now.";

        return new OrderSuggestionsResponse(
            storeId,
            rangeFrom,
            rangeTo,
            periodDays,
            summary,
            orderNow.Take(30).ToList(),
            skipForNow.Take(40).ToList());
    }

    public async Task<RestockListSupplierResponse> GetRestockListSupplierSuggestionAsync(
        Guid storeId,
        RestockListSupplierRequest request,
        CancellationToken cancellationToken = default)
    {
        var productIds = request.Lines.Select(l => l.ProductId).Distinct().ToList();

        var products = await _db.Products
            .AsNoTracking()
            .Where(p => p.StoreId == storeId && productIds.Contains(p.Id))
            .ToDictionaryAsync(p => p.Id, p => p.Name, cancellationToken);

        var lines = request.Lines
            .Where(l => products.ContainsKey(l.ProductId))
            .Select(l => new RestockListSupplierHelper.LineInput(
                l.ProductId,
                products[l.ProductId],
                l.Quantity))
            .ToList();

        if (lines.Count == 0)
        {
            return new RestockListSupplierResponse(
                null,
                null,
                "No matching catalog products found for this list.",
                Array.Empty<RestockListSupplierQuoteDto>());
        }

        var receipts = await _db.StockReceipts
            .AsNoTracking()
            .Where(r => r.StoreId == storeId
                        && r.SupplierName != null
                        && r.SupplierName != ""
                        && productIds.Contains(r.ProductId))
            .ToListAsync(cancellationToken);

        var result = RestockListSupplierHelper.Resolve(lines, receipts);

        var quotes = result.Quotes
            .Select(q => new RestockListSupplierQuoteDto(
                q.SupplierName,
                q.LinesCovered,
                q.TotalLines,
                q.EstimatedTotalCost,
                q.CoversFullList,
                q.Lines.Select(l => new RestockListSupplierLineBreakdownDto(
                    l.ProductId,
                    l.ProductLabel,
                    l.Quantity,
                    l.UnitCost,
                    l.LineTotal)).ToList(),
                q.MissingProductLabels))
            .ToList();

        return new RestockListSupplierResponse(
            result.RecommendedSupplierName,
            result.RecommendedTotalCost,
            result.Summary,
            quotes);
    }

    public async Task<ProductSupplierCompareResponse> CompareProductSuppliersBySearchAsync(
        Guid storeId,
        string search,
        CancellationToken cancellationToken = default)
    {
        var term = search.Trim().ToLowerInvariant();
        const int maxMatches = 20;

        var products = await _db.Products
            .AsNoTracking()
            .Where(p => p.StoreId == storeId && p.IsActive)
            .Where(p =>
                p.Name.ToLower().Contains(term) ||
                (p.Sku != null && p.Sku.ToLower().Contains(term)) ||
                (p.StockCode != null && p.StockCode.ToLower().Contains(term)) ||
                (p.Barcode != null && p.Barcode.ToLower().Contains(term)) ||
                p.Category.ToLower().Contains(term))
            .OrderBy(p => p.Name)
            .Take(maxMatches)
            .Select(p => new
            {
                p.Id,
                p.Name,
                p.Sku,
                p.StockCode,
                p.Barcode,
                StockOnHand = p.InventoryItems.Sum(i => i.Quantity - i.ReservedQuantity)
            })
            .ToListAsync(cancellationToken);

        var productIds = products.Select(p => p.Id).ToList();
        var receipts = productIds.Count == 0
            ? new List<StockReceipt>()
            : await _db.StockReceipts
                .AsNoTracking()
                .Where(r => r.StoreId == storeId
                            && productIds.Contains(r.ProductId)
                            && r.SupplierName != null
                            && r.SupplierName != "")
                .ToListAsync(cancellationToken);

        var inputs = products
            .Select(p => new ProductSupplierCompareHelper.ProductInput(
                p.Id,
                p.Name,
                p.Sku,
                p.StockCode,
                p.Barcode,
                p.StockOnHand))
            .ToList();

        var result = ProductSupplierCompareHelper.Resolve(search, inputs, receipts);

        return new ProductSupplierCompareResponse(
            search.Trim(),
            result.Summary,
            result.CheapestProductId,
            result.CheapestProductName,
            result.CheapestSupplier,
            result.CheapestAvgUnitCost,
            result.Matches.Select(m => new ProductSupplierCompareMatchDto(
                m.ProductId,
                m.Name,
                m.Sku,
                m.StockCode,
                m.Barcode,
                m.StockOnHand,
                m.SuggestedSupplier,
                m.AvgUnitCost,
                m.SupplierReason)).ToList());
    }

    public async Task<CatalogInsightsResponse> GetCatalogInsightsAsync(
        Guid storeId,
        CancellationToken cancellationToken = default)
    {
        var rows = await _db.Inventory
            .AsNoTracking()
            .Include(i => i.Product)
            .Where(i => i.Product.StoreId == storeId && i.Product.IsActive)
            .ToListAsync(cancellationToken);

        var today = DateOnly.FromDateTime(DateTime.UtcNow);

        var byProduct = rows
            .GroupBy(r => r.ProductId)
            .Select(g =>
            {
                var product = g.First().Product;
                var qty = g.Sum(x => x.Quantity);
                var nearestExpiry = g.Min(x => x.ExpiryDate);
                var needsExpiry = g.Any(x => x.NeedsOwnerExpiry);
                return new
                {
                    product.Id,
                    product.Name,
                    product.Category,
                    product.UnitPrice,
                    Qty = qty,
                    NearestExpiry = nearestExpiry,
                    NeedsExpiry = needsExpiry,
                    RetailValue = qty * product.UnitPrice
                };
            })
            .ToList();

        var stockByCategory = byProduct
            .GroupBy(p => string.IsNullOrWhiteSpace(p.Category) ? "Uncategorized" : p.Category)
            .Select(g => new CategoryTrendDto(
                g.Key,
                g.Sum(x => x.Qty),
                g.Sum(x => x.RetailValue)))
            .OrderByDescending(x => x.QuantitySold)
            .Take(12)
            .ToList();

        var topByStock = byProduct
            .OrderByDescending(p => p.Qty)
            .Take(10)
            .Select(p => new ProductTrendDto(p.Name, p.Qty, p.RetailValue))
            .ToList();

        var expiryBuckets = new Dictionary<string, int>
        {
            ["Expired"] = 0,
            ["≤ 1 day"] = 0,
            ["≤ 3 days"] = 0,
            ["≤ 7 days"] = 0,
            ["≤ 30 days"] = 0,
            ["Later"] = 0
        };

        foreach (var row in rows.Where(r => r.Quantity > 0))
        {
            var days = row.ExpiryDate.DayNumber - today.DayNumber;
            var bucket = days switch
            {
                < 0 => "Expired",
                <= 1 => "≤ 1 day",
                <= 3 => "≤ 3 days",
                <= 7 => "≤ 7 days",
                <= 30 => "≤ 30 days",
                _ => "Later"
            };
            expiryBuckets[bucket] += row.Quantity;
        }

        return new CatalogInsightsResponse(
            storeId,
            byProduct.Count,
            byProduct.Sum(p => p.Qty),
            byProduct.Sum(p => p.RetailValue),
            byProduct.Count(p => p.Qty <= 0),
            byProduct.Count(p => p.NeedsExpiry),
            byProduct.Count(p => p.Qty > 0 && p.NearestExpiry.DayNumber - today.DayNumber <= 7),
            stockByCategory,
            topByStock,
            expiryBuckets);
    }

    private static string SaleAggregateKey(SaleEvent sale) =>
        sale.ProductId?.ToString("N")
        ?? (BarcodeNormalizer.DigitsOnly(sale.Sku).Length >= 8
            ? $"barcode:{BarcodeNormalizer.DigitsOnly(sale.Sku)}"
            : $"sku:{sale.Sku?.Trim().ToUpperInvariant() ?? "unknown"}");

    private sealed record SaleAggregate(Guid? ProductId, string? Sku, string? Barcode, string Label, int UnitsSold);

    private async Task<CatalogProductLookup> BuildCatalogProductLookupAsync(Guid storeId, CancellationToken cancellationToken)
    {
        var products = await _db.Products
            .AsNoTracking()
            .Where(p => p.StoreId == storeId && (p.Barcode != null || p.Sku != null))
            .ToListAsync(cancellationToken);

        return new CatalogProductLookup(products);
    }

    private sealed class CatalogProductLookup
    {
        private readonly Dictionary<string, Product> _byBarcode;
        private readonly Dictionary<string, Product> _bySku;
        private readonly Dictionary<string, Product> _byStockCode;
        private readonly Dictionary<string, Product> _byNormalized;

        public CatalogProductLookup(IReadOnlyList<Product> products)
        {
            (_byBarcode, _bySku, _byStockCode, _byNormalized) = ProductCodeResolver.BuildLookups(products);
        }

        public Product? Resolve(SaleEvent sale)
        {
            if (sale.Product is not null)
                return sale.Product;

            if (string.IsNullOrWhiteSpace(sale.Sku))
                return null;

            return ProductCodeResolver.TryResolveFromLookups(sale.Sku, _byBarcode, _bySku, _byStockCode, _byNormalized, out var product)
                ? product
                : null;
        }
    }

    private static string SaleProductLabel(SaleEvent sale, CatalogProductLookup catalog)
    {
        var product = catalog.Resolve(sale);
        if (product is not null)
            return product.Name;

        if (!string.IsNullOrWhiteSpace(sale.ProductName))
            return sale.ProductName.Trim();

        var code = sale.Sku?.Trim();
        if (string.IsNullOrWhiteSpace(code))
            return "Unknown";

        return BarcodeNormalizer.DigitsOnly(code).Length >= 8 ? $"EAN {code}" : $"SKU {code}";
    }

    private static string SaleCategoryLabel(SaleEvent sale, CatalogProductLookup catalog)
    {
        var product = catalog.Resolve(sale);
        if (product is not null && !string.IsNullOrWhiteSpace(product.Category))
            return product.Category;

        if (!string.IsNullOrWhiteSpace(sale.CategoryName))
            return sale.CategoryName.Trim();

        return $"{SaleProductLabel(sale, catalog)} (no category mentioned)";
    }

    private static string Season(int month) => month switch
    {
        12 or 1 or 2 => "Winter",
        3 or 4 or 5 => "Spring",
        6 or 7 or 8 => "Summer",
        _ => "Autumn"
    };
}
