using Microsoft.EntityFrameworkCore;
using Supermarket.Application.Common;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Application.Customer.Interfaces;
using Supermarket.Application.Customer.Models;
using Supermarket.Domain.Entities;
using Supermarket.Domain.Enums;

namespace Supermarket.Infrastructure.Customer;

public sealed class ShoppingListService : IShoppingListService
{
    private const int MaxItems = 60;
    private const int MaxQuantity = 99;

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

        var offers = await LoadOffersAsync(term, storeId: null, take: 48, cancellationToken);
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
            item.IsChecked = isChecked;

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
            item.UpdatedAtUtc = DateTime.UtcNow;
        }

        await _db.SaveChangesAsync(cancellationToken);
        return await BuildListAsync(cancellationToken);
    }

    public async Task<ShopShoppingListResultDto> ShopAsync(Guid storeId, CancellationToken cancellationToken = default)
    {
        EnsureCustomer();
        var store = await _db.Stores.AsNoTracking()
            .FirstOrDefaultAsync(s => s.Id == storeId && s.IsActive, cancellationToken)
            ?? throw new InvalidOperationException("Store not found.");

        var items = await _db.ShoppingListItems
            .Where(i => i.CustomerId == _currentUser.UserId && !i.IsChecked)
            .OrderBy(i => i.CreatedAtUtc)
            .ToListAsync(cancellationToken);

        var added = new List<string>();
        var skipped = new List<string>();

        foreach (var item in items)
        {
            var productId = await ResolveProductAtStoreAsync(item, store.Id, cancellationToken);
            if (productId is null)
            {
                skipped.Add(item.Name);
                continue;
            }

            try
            {
                await _commerce.AddToCartAsync(productId.Value, item.Quantity, cancellationToken);
                added.Add(item.Name);
            }
            catch (InvalidOperationException)
            {
                skipped.Add(item.Name);
            }
        }

        var cart = await _commerce.GetActiveCartAsync(store.Id, cancellationToken, recoverUnpaidOrders: false);
        return new ShopShoppingListResultDto(cart, added, skipped);
    }

    private async Task<ShoppingListDto> BuildListAsync(CancellationToken cancellationToken)
    {
        var items = await _db.ShoppingListItems.AsNoTracking()
            .Where(i => i.CustomerId == _currentUser.UserId)
            .OrderBy(i => i.IsChecked)
            .ThenBy(i => i.CreatedAtUtc)
            .ToListAsync(cancellationToken);

        var result = new List<ShoppingListItemDto>(items.Count);
        foreach (var item in items)
        {
            var offers = await LoadOffersAsync(item.Name, storeId: null, take: 24, cancellationToken);
            if (item.ProductId is Guid linkedId && offers.All(o => o.ProductId != linkedId))
            {
                var linked = await LoadOfferAsync(linkedId, cancellationToken);
                if (linked is not null)
                    offers.Insert(0, linked);
            }

            var ranked = RankOffers(offers);
            var chosen = item.ProductId is Guid productId
                ? ranked.FirstOrDefault(o => o.ProductId == productId) ?? ranked.FirstOrDefault()
                : ranked.FirstOrDefault();
            var cheapest = ranked.Where(o => o.InStock).OrderBy(o => o.Price).ThenBy(o => o.StoreName).FirstOrDefault()
                ?? ranked.FirstOrDefault();
            var others = ranked
                .Where(o => cheapest is null || o.ProductId != cheapest.ProductId)
                .Take(4)
                .ToList();

            result.Add(new ShoppingListItemDto(
                item.Id,
                item.Name,
                item.Quantity,
                item.IsChecked,
                chosen?.ProductId ?? item.ProductId,
                chosen?.StoreId,
                chosen?.StoreName,
                chosen?.Price,
                chosen?.InStock ?? false,
                chosen?.AvailableQuantity ?? 0,
                cheapest,
                others));
        }

        return new ShoppingListDto(result);
    }

    private async Task<Guid?> ResolveProductAtStoreAsync(
        ShoppingListItem item,
        Guid storeId,
        CancellationToken cancellationToken)
    {
        if (item.ProductId is Guid linkedId)
        {
            var linked = await LoadOfferAsync(linkedId, cancellationToken);
            if (linked is not null && linked.StoreId == storeId && linked.InStock && linked.AvailableQuantity >= item.Quantity)
                return linked.ProductId;
        }

        var offers = await LoadOffersAsync(item.Name, storeId, take: 12, cancellationToken);
        return RankOffers(offers)
            .FirstOrDefault(o => o.InStock && o.AvailableQuantity >= item.Quantity)
            ?.ProductId;
    }

    private async Task<List<ShoppingListOfferDto>> LoadOffersAsync(
        string term,
        Guid? storeId,
        int take,
        CancellationToken cancellationToken)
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
                row.UnitPrice,
                SellingPrice(row.UnitPrice, row.Discounted),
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
            row.UnitPrice,
            SellingPrice(row.UnitPrice, row.Discounted),
            available,
            available > 0);
    }

    private static IReadOnlyList<ShoppingListSuggestionDto> GroupSuggestions(
        IReadOnlyList<ShoppingListOfferDto> offers,
        string term)
    {
        return offers
            .GroupBy(o => o.Name.Trim().ToLowerInvariant())
            .Select(group =>
            {
                var ranked = RankOffers(group.ToList());
                var best = ranked.First();
                return new ShoppingListSuggestionDto(
                    best.Name,
                    best,
                    ranked.Skip(1).Take(4).ToList());
            })
            .OrderByDescending(s => s.Best.InStock)
            .ThenByDescending(s => s.Name.StartsWith(term, StringComparison.OrdinalIgnoreCase))
            .ThenBy(s => s.Best.Price)
            .ThenBy(s => s.Name)
            .Take(8)
            .ToList();
    }

    private static List<ShoppingListOfferDto> RankOffers(IReadOnlyList<ShoppingListOfferDto> offers) =>
        offers
            .OrderByDescending(o => o.InStock)
            .ThenBy(o => o.Price)
            .ThenBy(o => o.StoreName)
            .ToList();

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
