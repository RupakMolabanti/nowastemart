using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using Supermarket.Application.Common;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Application.Customer;
using Supermarket.Application.Customer.Interfaces;
using Supermarket.Application.Customer.Models;
using Supermarket.Domain.Entities;
using Supermarket.Domain.Enums;

namespace Supermarket.Infrastructure.Customer;

public sealed class ShoppingListService : IShoppingListService
{
    private const int MaxItems = 60;
    private const int MaxQuantity = 99;

    private const int TierExact = 0;
    private const int TierWholeWord = 1;
    private const int TierSubstring = 2;
    private const int NoAutoPick = -1;

    private readonly IApplicationDbContext _db;
    private readonly ICurrentUser _currentUser;
    private readonly ICustomerCommerceService _commerce;

    public ShoppingListService(
        IApplicationDbContext db,
        ICurrentUser currentUser,
        ICustomerCommerceService commerce)
    {
        _db = db;
        _currentUser = currentUser;
        _commerce = commerce;
    }

    public async Task<ShoppingListDto> GetAsync(CancellationToken cancellationToken = default)
    {
        EnsureCustomer();
        return await BuildListAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<ShoppingListSuggestionDto>> SuggestAsync(
        string query,
        CancellationToken cancellationToken = default)
    {
        EnsureCustomer();
        var term = (query ?? string.Empty).Trim();
        if (term.Length < 1)
            return [];

        var offers = await LoadOffersAsync(term, storeId: null, take: 48, cancellationToken, inStockOnly: true);
        return GroupSuggestions(offers, term);
    }

    public async Task<ShoppingListDto> AddAsync(
        AddShoppingListItemRequest request,
        CancellationToken cancellationToken = default)
    {
        EnsureCustomer();
        var quantity = ClampQuantity(request.Quantity ?? 1);
        var product = request.ProductId is Guid productId
            ? await LoadActiveProductAsync(productId, cancellationToken)
            : null;

        var name = product is null
            ? CleanName(request.Name)
            : ProductDisplayNameCleaner.ForCustomer(product.DisplayName, product.Name);

        if (string.IsNullOrWhiteSpace(name))
            throw new InvalidOperationException("Enter a product name.");

        var existing = await _db.ShoppingListItems
            .FirstOrDefaultAsync(
                i => i.CustomerId == _currentUser.UserId
                     && !i.IsChecked
                     && ((product != null && i.ProductId == product.Id)
                         || (product == null && i.ProductId == null && i.Name.ToLower() == name.ToLower())),
                cancellationToken);

        if (existing is not null)
        {
            existing.Quantity = ClampQuantity(existing.Quantity + quantity);
            existing.UpdatedAtUtc = DateTime.UtcNow;
        }
        else
        {
            var count = await _db.ShoppingListItems.CountAsync(i => i.CustomerId == _currentUser.UserId, cancellationToken);
            if (count >= MaxItems)
                throw new InvalidOperationException("Your shopping list is full. Remove an item to add another.");

            _db.ShoppingListItems.Add(new ShoppingListItem
            {
                CustomerId = _currentUser.UserId,
                Name = name,
                ProductId = product?.Id,
                Quantity = quantity,
                IsChecked = false
            });
        }

        await _db.SaveChangesAsync(cancellationToken);
        return await BuildListAsync(cancellationToken);
    }

    public async Task<ShoppingListDto> UpdateAsync(
        Guid itemId,
        UpdateShoppingListItemRequest request,
        CancellationToken cancellationToken = default)
    {
        EnsureCustomer();
        var item = await RequireItemAsync(itemId, cancellationToken);

        if (request.ProductId is Guid productId)
        {
            var product = await LoadActiveProductAsync(productId, cancellationToken);
            item.ProductId = product.Id;
            item.Name = ProductDisplayNameCleaner.ForCustomer(product.DisplayName, product.Name);
        }
        else if (request.Name is not null)
        {
            item.Name = CleanName(request.Name);
            if (string.IsNullOrWhiteSpace(item.Name))
                throw new InvalidOperationException("Enter a product name.");
        }

        if (request.Quantity is int quantity)
            item.Quantity = ClampQuantity(quantity);

        if (request.IsChecked is bool isChecked)
        {
            item.IsChecked = isChecked;
            if (!isChecked)
                ClearCartTag(item);
        }

        item.UpdatedAtUtc = DateTime.UtcNow;
        await _db.SaveChangesAsync(cancellationToken);
        return await BuildListAsync(cancellationToken);
    }

    public async Task<ShoppingListDto> RemoveAsync(Guid itemId, CancellationToken cancellationToken = default)
    {
        EnsureCustomer();
        var item = await RequireItemAsync(itemId, cancellationToken);
        _db.ShoppingListItems.Remove(item);
        await _db.SaveChangesAsync(cancellationToken);
        return await BuildListAsync(cancellationToken);
    }

    public async Task<ShoppingListDto> ClearCheckedAsync(CancellationToken cancellationToken = default)
    {
        EnsureCustomer();
        var checkedItems = await _db.ShoppingListItems
            .Where(i => i.CustomerId == _currentUser.UserId && i.IsChecked)
            .ToListAsync(cancellationToken);
        _db.ShoppingListItems.RemoveRange(checkedItems);
        await _db.SaveChangesAsync(cancellationToken);
        return await BuildListAsync(cancellationToken);
    }

    public async Task<ShoppingListDto> UncheckAllAsync(CancellationToken cancellationToken = default)
    {
        EnsureCustomer();
        var items = await _db.ShoppingListItems
            .Where(i => i.CustomerId == _currentUser.UserId && i.IsChecked)
            .ToListAsync(cancellationToken);
        foreach (var item in items)
        {
            item.IsChecked = false;
            ClearCartTag(item);
            item.UpdatedAtUtc = DateTime.UtcNow;
        }

        await _db.SaveChangesAsync(cancellationToken);
        return await BuildListAsync(cancellationToken);
    }

    public async Task<ShopShoppingListResultDto> ShopAsync(
        ShopShoppingListRequest request,
        CancellationToken cancellationToken = default)
    {
        EnsureCustomer();
        var store = await _db.Stores.AsNoTracking()
            .FirstOrDefaultAsync(s => s.Id == request.StoreId && s.IsActive, cancellationToken)
            ?? throw new InvalidOperationException("Store not found.");

        var items = await _db.ShoppingListItems
            .Where(i => i.CustomerId == _currentUser.UserId && !i.IsChecked)
            .OrderBy(i => i.CreatedAtUtc)
            .ToListAsync(cancellationToken);

        var previewed = request.Lines?
            .GroupBy(l => l.ItemId)
            .ToDictionary(g => g.Key, g => g.First().ProductId);

        var added = new List<string>();
        var skipped = new List<string>();

        foreach (var item in items)
        {
            Guid? productId;
            if (previewed is null)
            {
                var match = await MatchItemAsync(item, cancellationToken);
                productId = PickAtStore(match, store.Id)?.ProductId;
            }
            else if (previewed.TryGetValue(item.Id, out var previewedProductId))
            {
                var offer = await LoadOfferAsync(previewedProductId, cancellationToken);
                productId = offer is not null && offer.StoreId == store.Id ? offer.ProductId : null;
            }
            else
            {
                productId = null;
            }

            if (productId is null)
            {
                skipped.Add(item.Name);
                continue;
            }

            try
            {
                await _commerce.AddToCartAsync(productId.Value, item.Quantity, cancellationToken);
                added.Add(item.Name);
                item.IsChecked = true;
                item.AddedToCartStoreId = store.Id;
                item.AddedToCartAtUtc = DateTime.UtcNow;
                item.UpdatedAtUtc = DateTime.UtcNow;
            }
            catch (InvalidOperationException)
            {
                skipped.Add(item.Name);
            }
        }

        await _db.SaveChangesAsync(cancellationToken);
        var cart = await _commerce.GetActiveCartAsync(store.Id, cancellationToken, recoverUnpaidOrders: false);
        return new ShopShoppingListResultDto(cart, added, skipped, await BuildListAsync(cancellationToken));
    }

    private sealed record ItemMatch(ShoppingListItem Item, List<ShoppingListOfferDto> Offers, int AllowedTier)
    {
        /// <summary>Offers good enough to auto-pick, or every offer when only loose matches exist.</summary>
        public List<ShoppingListOfferDto> Choices => AllowedTier == NoAutoPick
            ? Offers
            : Offers.Where(o => o.ProductId == Item.ProductId || MatchTier(o.Name, Item.Name) <= AllowedTier).ToList();
    }

    private async Task<ShoppingListDto> BuildListAsync(CancellationToken cancellationToken)
    {
        var items = await _db.ShoppingListItems.AsNoTracking()
            .Where(i => i.CustomerId == _currentUser.UserId)
            .OrderBy(i => i.IsChecked)
            .ThenBy(i => i.CreatedAtUtc)
            .ToListAsync(cancellationToken);

        var cartStoreIds = items
            .Where(i => i.AddedToCartStoreId != null)
            .Select(i => i.AddedToCartStoreId!.Value)
            .Distinct()
            .ToList();
        var cartStoreNames = cartStoreIds.Count == 0
            ? new Dictionary<Guid, string>()
            : await _db.Stores.AsNoTracking()
                .Where(s => cartStoreIds.Contains(s.Id))
                .ToDictionaryAsync(s => s.Id, s => s.Name, cancellationToken);

        var result = new List<ShoppingListItemDto>(items.Count);
        var openMatches = new List<ItemMatch>();
        foreach (var item in items)
        {
            var match = await MatchItemAsync(item, cancellationToken);
            if (!item.IsChecked)
                openMatches.Add(match);

            var choices = RankOffers(match.Choices, item.Name);
            var linked = item.ProductId is Guid productId
                ? match.Offers.FirstOrDefault(o => o.ProductId == productId)
                : null;
            var cheapest = choices.Where(o => o.InStock).OrderBy(o => o.Price).ThenBy(o => o.StoreName).FirstOrDefault()
                ?? choices.FirstOrDefault();
            var others = choices
                .Where(o => cheapest is null || o.ProductId != cheapest.ProductId)
                .Take(item.ProductId is null ? 8 : 4)
                .ToList();
            var matchCount = item.ProductId is null
                ? choices.Select(o => o.Name.Trim().ToLowerInvariant()).Distinct().Count()
                : 0;

            result.Add(new ShoppingListItemDto(
                item.Id,
                item.Name,
                item.Quantity,
                item.IsChecked,
                item.ProductId,
                linked?.StoreId,
                linked?.StoreName,
                linked?.Price,
                linked?.InStock ?? false,
                linked?.AvailableQuantity ?? 0,
                cheapest,
                others,
                item.AddedToCartStoreId,
                item.AddedToCartStoreId is Guid cartStoreId && cartStoreNames.TryGetValue(cartStoreId, out var cartStoreName)
                    ? cartStoreName
                    : null,
                matchCount));
        }

        return new ShoppingListDto(result, BuildStoreBaskets(openMatches));
    }

    private static IReadOnlyList<ShoppingListStoreBasketDto> BuildStoreBaskets(IReadOnlyList<ItemMatch> openMatches)
    {
        var stores = openMatches
            .SelectMany(match => match.Offers)
            .Where(o => o.InStock)
            .GroupBy(o => o.StoreId)
            .Select(group => (StoreId: group.Key, StoreName: group.First().StoreName));

        return stores
            .Select(store =>
            {
                var lines = new List<ShoppingListBasketLineDto>();
                var missing = new List<string>();
                foreach (var match in openMatches)
                {
                    var pick = PickAtStore(match, store.StoreId);
                    if (pick is null)
                    {
                        missing.Add(match.Item.Name);
                        continue;
                    }

                    lines.Add(new ShoppingListBasketLineDto(
                        match.Item.Id,
                        match.Item.Name,
                        pick.ProductId,
                        pick.Name,
                        match.Item.Quantity,
                        pick.Price,
                        pick.Price * match.Item.Quantity));
                }

                return new ShoppingListStoreBasketDto(
                    store.StoreId,
                    store.StoreName,
                    lines.Count,
                    openMatches.Count,
                    lines.Sum(line => line.LineTotal),
                    missing,
                    lines);
            })
            .Where(basket => basket.ItemCount > 0)
            .OrderByDescending(basket => basket.ItemCount)
            .ThenBy(basket => basket.Total)
            .ThenBy(basket => basket.StoreName)
            .Take(6)
            .ToList();
    }

    /// <summary>Linked product first; otherwise the closest-named in-stock product at the store, cheapest on ties.</summary>
    private static ShoppingListOfferDto? PickAtStore(ItemMatch match, Guid storeId)
    {
        var item = match.Item;
        if (item.ProductId is Guid linkedId)
        {
            var linked = match.Offers.FirstOrDefault(o => o.ProductId == linkedId);
            if (linked is not null && linked.StoreId == storeId && linked.InStock && linked.AvailableQuantity >= item.Quantity)
                return linked;
        }

        if (match.AllowedTier == NoAutoPick)
            return null;

        return match.Offers
            .Where(o => o.StoreId == storeId && o.InStock && o.AvailableQuantity >= item.Quantity)
            .Select(o => (Offer: o, Tier: MatchTier(o.Name, item.Name)))
            .Where(x => x.Tier <= match.AllowedTier)
            .OrderBy(x => x.Tier)
            .ThenBy(x => x.Offer.Price)
            .ThenBy(x => x.Offer.Name)
            .Select(x => x.Offer)
            .FirstOrDefault();
    }

    private async Task<ItemMatch> MatchItemAsync(ShoppingListItem item, CancellationToken cancellationToken)
    {
        var offers = await LoadOffersAsync(item.Name, storeId: null, take: 48, cancellationToken);
        if (item.ProductId is Guid linkedId && offers.All(o => o.ProductId != linkedId))
        {
            var linked = await LoadOfferAsync(linkedId, cancellationToken);
            if (linked is not null)
                offers.Insert(0, linked);
        }

        var bestTier = offers.Count == 0 ? int.MaxValue : offers.Min(o => MatchTier(o.Name, item.Name));
        var allowedTier = bestTier <= TierSubstring ? Math.Max(bestTier, TierWholeWord) : NoAutoPick;
        return new ItemMatch(item, offers, allowedTier);
    }

    /// <summary>0 exact name, 1 whole word(s), 2 part of a word, 3 matched only on raw name or category.</summary>
    internal static int MatchTier(string productName, string term)
    {
        var name = productName.Trim();
        var wanted = term.Trim();
        if (wanted.Length == 0)
            return TierSubstring + 1;
        if (name.Equals(wanted, StringComparison.OrdinalIgnoreCase))
            return TierExact;
        if (Regex.IsMatch(name, $@"(?<![\p{{L}}\p{{N}}]){Regex.Escape(wanted)}(?![\p{{L}}\p{{N}}])", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant))
            return TierWholeWord;
        if (name.Contains(wanted, StringComparison.OrdinalIgnoreCase))
            return TierSubstring;
        return TierSubstring + 1;
    }

    private async Task<List<ShoppingListOfferDto>> LoadOffersAsync(
        string term,
        Guid? storeId,
        int take,
        CancellationToken cancellationToken,
        bool inStockOnly = false)
    {
        var trimmed = term.Trim();
        var like = $"%{EscapeLikePattern(trimmed)}%";
        var prefix = $"{EscapeLikePattern(trimmed)}%";
        var query = _db.Products.AsNoTracking()
            .Where(p => p.IsActive && p.Store.IsActive)
            .Where(p =>
                EF.Functions.ILike(p.Name, like)
                || (p.DisplayName != null && EF.Functions.ILike(p.DisplayName, like))
                || EF.Functions.ILike(p.Category, like));

        if (storeId is Guid scoped)
            query = query.Where(p => p.StoreId == scoped);

        if (inStockOnly)
            query = query.Where(p => p.InventoryItems.Sum(i => i.Quantity - i.ReservedQuantity) > 0);

        var rows = await query
            .OrderByDescending(p =>
                EF.Functions.ILike(p.Name, prefix)
                || (p.DisplayName != null && EF.Functions.ILike(p.DisplayName, prefix)))
            .ThenBy(p => p.Name)
            .Select(p => new
            {
                p.Id,
                p.Name,
                p.DisplayName,
                p.UnitPrice,
                p.StoreId,
                StoreName = p.Store.Name,
                Available = p.InventoryItems.Sum(i => (int?)(i.Quantity - i.ReservedQuantity)) ?? 0,
                Discounted = p.InventoryItems.Min(i => (decimal?)i.DiscountedUnitPrice)
            })
            .Take(take)
            .ToListAsync(cancellationToken);

        return rows.Select(row =>
        {
            var available = Math.Max(0, row.Available);
            return new ShoppingListOfferDto(
                row.Id,
                ProductDisplayNameCleaner.ForCustomer(row.DisplayName, row.Name),
                row.StoreId,
                row.StoreName,
                CustomerItemMarkup.Apply(row.UnitPrice),
                CustomerItemMarkup.Apply(SellingPrice(row.UnitPrice, row.Discounted)),
                available,
                available > 0);
        }).ToList();
    }

    private async Task<ShoppingListOfferDto?> LoadOfferAsync(Guid productId, CancellationToken cancellationToken)
    {
        var row = await _db.Products.AsNoTracking()
            .Where(p => p.Id == productId && p.IsActive && p.Store.IsActive)
            .Select(p => new
            {
                p.Id,
                p.Name,
                p.DisplayName,
                p.UnitPrice,
                p.StoreId,
                StoreName = p.Store.Name,
                Available = p.InventoryItems.Sum(i => (int?)(i.Quantity - i.ReservedQuantity)) ?? 0,
                Discounted = p.InventoryItems.Min(i => (decimal?)i.DiscountedUnitPrice)
            })
            .FirstOrDefaultAsync(cancellationToken);

        if (row is null)
            return null;

        var available = Math.Max(0, row.Available);
        return new ShoppingListOfferDto(
            row.Id,
            ProductDisplayNameCleaner.ForCustomer(row.DisplayName, row.Name),
            row.StoreId,
            row.StoreName,
            CustomerItemMarkup.Apply(row.UnitPrice),
            CustomerItemMarkup.Apply(SellingPrice(row.UnitPrice, row.Discounted)),
            available,
            available > 0);
    }

    internal static IReadOnlyList<ShoppingListSuggestionDto> GroupSuggestions(
        IReadOnlyList<ShoppingListOfferDto> offers,
        string term)
    {
        return offers
            .Where(o => o.InStock)
            .GroupBy(o => o.Name.Trim().ToLowerInvariant())
            .Select(group =>
            {
                var ranked = RankOffers(group.ToList(), term);
                var best = ranked.First();
                return new ShoppingListSuggestionDto(
                    best.Name,
                    best,
                    ranked.Skip(1).Take(4).ToList());
            })
            .OrderByDescending(s => s.Best.InStock)
            .ThenBy(s => MatchTier(s.Name, term))
            .ThenByDescending(s => s.Name.StartsWith(term, StringComparison.OrdinalIgnoreCase))
            .ThenBy(s => s.Best.Price)
            .ThenBy(s => s.Name)
            .Take(8)
            .ToList();
    }

    private static List<ShoppingListOfferDto> RankOffers(IReadOnlyList<ShoppingListOfferDto> offers, string term) =>
        offers
            .OrderByDescending(o => o.InStock)
            .ThenBy(o => MatchTier(o.Name, term))
            .ThenBy(o => o.Price)
            .ThenBy(o => o.StoreName)
            .ToList();

    private static void ClearCartTag(ShoppingListItem item)
    {
        item.AddedToCartStoreId = null;
        item.AddedToCartAtUtc = null;
    }

    private async Task<Product> LoadActiveProductAsync(Guid productId, CancellationToken cancellationToken)
    {
        return await _db.Products.AsNoTracking()
            .FirstOrDefaultAsync(p => p.Id == productId && p.IsActive && p.Store.IsActive, cancellationToken)
            ?? throw new InvalidOperationException("Product not found.");
    }

    private async Task<ShoppingListItem> RequireItemAsync(Guid itemId, CancellationToken cancellationToken)
    {
        return await _db.ShoppingListItems
            .FirstOrDefaultAsync(i => i.Id == itemId && i.CustomerId == _currentUser.UserId, cancellationToken)
            ?? throw new InvalidOperationException("List item not found.");
    }

    private void EnsureCustomer()
    {
        if (_currentUser.Role != UserRole.Customer)
            throw new UnauthorizedAccessException("Customer access required.");
    }

    private static int ClampQuantity(int quantity)
    {
        if (quantity < 1)
            throw new InvalidOperationException("Quantity must be at least 1.");
        return Math.Min(quantity, MaxQuantity);
    }

    private static string CleanName(string? name)
    {
        var trimmed = (name ?? string.Empty).Trim();
        return trimmed.Length <= 120 ? trimmed : trimmed[..120];
    }

    private static decimal SellingPrice(decimal unitPrice, decimal? discounted) =>
        discounted is > 0 && discounted < unitPrice ? discounted.Value : unitPrice;

    private static string EscapeLikePattern(string value) =>
        value
            .Replace("\\", "\\\\", StringComparison.Ordinal)
            .Replace("%", "\\%", StringComparison.Ordinal)
            .Replace("_", "\\_", StringComparison.Ordinal);
}
