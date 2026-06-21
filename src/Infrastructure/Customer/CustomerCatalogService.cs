using Microsoft.EntityFrameworkCore;
using Supermarket.Application.Common;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Application.Common.Models;
using Supermarket.Application.Customer.Interfaces;
using Supermarket.Application.Customer.Models;
using Supermarket.Infrastructure.Persistence.FullTextSearch;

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
        var skip = Math.Max(0, (Math.Max(1, page) - 1) * Math.Clamp(pageSize, 1, 100));
        var take = Math.Clamp(pageSize, 1, 100);

        var query = _db.Inventory
            .AsNoTracking()
            .Include(i => i.Product).ThenInclude(p => p.Store)
            .Where(i => !i.NeedsOwnerExpiry && i.Quantity > i.ReservedQuantity && i.DiscountPercent > 0 && !i.IsDamaged)
            .OrderByDescending(i => i.DiscountPercent)
            .ThenBy(i => i.ExpiryDate)
            .Select(MapOffer());

        var total = await query.CountAsync(cancellationToken);
        var items = await query.Skip(skip).Take(take).ToListAsync(cancellationToken);
        return PagedResult<DiscountProductDto>.Create(items, Math.Max(1, page), take, total);
    }

    public async Task<PagedResult<DiscountProductDto>> GetImperfectSaleAsync(int page, int pageSize, CancellationToken cancellationToken = default)
    {
        var skip = Math.Max(0, (Math.Max(1, page) - 1) * Math.Clamp(pageSize, 1, 100));
        var take = Math.Clamp(pageSize, 1, 100);

        var query = _db.Inventory
            .AsNoTracking()
            .Include(i => i.Product).ThenInclude(p => p.Store)
            .Where(i => !i.NeedsOwnerExpiry && i.Quantity > i.ReservedQuantity && i.IsDamaged)
            .OrderByDescending(i => i.DiscountPercent)
            .ThenBy(i => i.ExpiryDate)
            .Select(MapOffer());

        var total = await query.CountAsync(cancellationToken);
        var items = await query.Skip(skip).Take(take).ToListAsync(cancellationToken);
        return PagedResult<DiscountProductDto>.Create(items, Math.Max(1, page), take, total);
    }

    public async Task<PagedResult<DiscountProductDto>> SearchProductsAsync(string query, int page, int pageSize, CancellationToken cancellationToken = default)
    {
        var skip = Math.Max(0, (Math.Max(1, page) - 1) * Math.Clamp(pageSize, 1, 100));
        var take = Math.Clamp(pageSize, 1, 100);
        var trimmed = (query ?? string.Empty).Trim();

        IQueryable<Domain.Entities.InventoryItem> offersQuery = _db.Inventory
            .AsNoTracking()
            .Include(i => i.Product).ThenInclude(p => p.Store)
            .Where(i => !i.NeedsOwnerExpiry && i.Quantity > i.ReservedQuantity && (i.DiscountPercent > 0 || i.IsDamaged));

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

            offersQuery = offersQuery.Where(i => matchedIds.Contains(i.ProductId));
        }
        else
        {
            var productIds = _db.Products.AsNoTracking().Where(p => p.IsActive).WhereMatchesSearch(trimmed).Select(p => p.Id);
            offersQuery = offersQuery.Where(i => productIds.Contains(i.ProductId));
        }

        var offers = offersQuery
            .OrderByDescending(i => i.IsDamaged)
            .ThenByDescending(i => i.DiscountPercent)
            .ThenBy(i => i.ExpiryDate)
            .Select(MapOffer());

        var total = await offers.CountAsync(cancellationToken);
        var items = await offers.Skip(skip).Take(take).ToListAsync(cancellationToken);
        return PagedResult<DiscountProductDto>.Create(items, Math.Max(1, page), take, total);
    }

    public async Task<ProductDetailsDto?> GetProductDetailsAsync(Guid productId, CancellationToken cancellationToken = default)
    {
        var product = await _db.Products.AsNoTracking().FirstOrDefaultAsync(p => p.Id == productId && p.IsActive, cancellationToken);
        if (product is null) return null;

        var offers = await _db.Inventory
            .AsNoTracking()
            .Include(i => i.Product).ThenInclude(p => p.Store)
            .Where(i => !i.NeedsOwnerExpiry && i.ProductId == productId && i.Quantity > i.ReservedQuantity)
            .OrderByDescending(i => i.IsDamaged)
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
        var stores = await _db.Stores.AsNoTracking().Where(s => s.IsActive && s.Latitude != null && s.Longitude != null).ToListAsync(cancellationToken);

        return stores.Select(s =>
            {
                var d = Haversine(latitude, longitude, s.Latitude!.Value, s.Longitude!.Value);
                return new StoreDto(s.Id, s.Name, s.City, s.AddressLine1, s.Latitude, s.Longitude, d);
            })
            .Where(s => s.DistanceKm <= radiusKm)
            .OrderBy(s => s.DistanceKm)
            .ToList();
    }

    public async Task<AiChatResponse> AskAssistantAsync(string message, CancellationToken cancellationToken = default)
    {
        var normalized = (message ?? string.Empty).Trim();
        var searchTerm = ExtractSearchTerm(normalized);

        var candidates = await _db.Inventory
            .AsNoTracking()
            .Include(i => i.Product).ThenInclude(p => p.Store)
            .Where(i => !i.NeedsOwnerExpiry && i.Quantity > i.ReservedQuantity && (i.DiscountPercent > 0 || i.IsDamaged))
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
            i.Product.ImageUrl);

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