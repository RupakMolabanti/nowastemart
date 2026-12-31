using Microsoft.EntityFrameworkCore;
using Supermarket.Application.Auth.Interfaces;
using Supermarket.Application.Banners.Interfaces;
using Supermarket.Application.Banners.Models;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Domain.Entities;

namespace Supermarket.Infrastructure.Banners;

public sealed class StoreBannerService : IStoreBannerService
{
    public const int MaxFreeBannersPerStore = 5;

    private readonly IApplicationDbContext _db;
    private readonly IStoreScopeService _storeScope;
    private readonly IImageStorageService _images;

    public StoreBannerService(
        IApplicationDbContext db,
        IStoreScopeService storeScope,
        IImageStorageService images)
    {
        _db = db;
        _storeScope = storeScope;
        _images = images;
    }

    public async Task<IReadOnlyList<StoreBannerDto>> ListForStoreAsync(
        Guid storeId,
        CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);

        var rows = await _db.StoreBanners.AsNoTracking()
            .Include(b => b.Store)
            .Include(b => b.Products)
                .ThenInclude(p => p.Product)
            .Where(b => b.StoreId == storeId)
            .OrderBy(b => b.SortOrder)
            .ThenByDescending(b => b.CreatedAtUtc)
            .ToListAsync(cancellationToken);
        return rows.Select(ToDto).ToList();
    }

    public async Task<StoreBannerDto> CreateAsync(
        Guid storeId,
        Stream imageStream,
        string fileName,
        string? title,
        IReadOnlyList<Guid>? productIds,
        int sortOrder,
        CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);

        var store = await _db.Stores.AsNoTracking()
            .FirstOrDefaultAsync(s => s.Id == storeId && s.IsActive, cancellationToken)
            ?? throw new InvalidOperationException("Store not found.");

        var count = await _db.StoreBanners.CountAsync(b => b.StoreId == storeId && b.IsActive, cancellationToken);
        if (count >= MaxFreeBannersPerStore)
            throw new InvalidOperationException(
                $"You can promote up to {MaxFreeBannersPerStore} banners for free. Remove one to add another.");

        var resolvedIds = await ValidateProductIdsAsync(storeId, productIds, cancellationToken);

        var imageUrl = await _images.UploadStoreBannerAsync(imageStream, fileName, cancellationToken);
        var banner = new StoreBanner
        {
            StoreId = storeId,
            ImageUrl = imageUrl,
            Title = string.IsNullOrWhiteSpace(title) ? null : title.Trim(),
            SortOrder = sortOrder,
            IsActive = true,
            IsPaidPromotion = false,
        };

        for (var i = 0; i < resolvedIds.Count; i++)
        {
            banner.Products.Add(new StoreBannerProduct
            {
                ProductId = resolvedIds[i],
                SortOrder = i,
            });
        }

        _db.StoreBanners.Add(banner);
        await _db.SaveChangesAsync(cancellationToken);

        return await LoadDtoAsync(banner.Id, cancellationToken)
            ?? throw new InvalidOperationException("Banner could not be loaded after create.");
    }

    public async Task<StoreBannerDto> CreateFromGeneratedPosterAsync(
        Guid storeId,
        Guid generatedPosterId,
        string? title,
        IReadOnlyList<Guid>? productIds,
        int sortOrder,
        CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);

        var poster = await _db.GeneratedAppPosters.AsNoTracking()
            .FirstOrDefaultAsync(p => p.Id == generatedPosterId && p.StoreId == storeId, cancellationToken)
            ?? throw new InvalidOperationException("Generate a 1:1 app poster first, then publish that poster.");

        var count = await _db.StoreBanners.CountAsync(b => b.StoreId == storeId && b.IsActive, cancellationToken);
        if (count >= MaxFreeBannersPerStore)
            throw new InvalidOperationException(
                $"You can promote up to {MaxFreeBannersPerStore} banners for free. Remove one to add another.");

        var resolvedIds = await ValidateProductIdsAsync(storeId, productIds, cancellationToken);
        var banner = new StoreBanner
        {
            StoreId = storeId,
            ImageUrl = poster.ImageUrl,
            Title = string.IsNullOrWhiteSpace(title) ? poster.ProductName : title.Trim(),
            SortOrder = sortOrder,
            IsActive = true,
            IsPaidPromotion = false,
        };

        for (var i = 0; i < resolvedIds.Count; i++)
        {
            banner.Products.Add(new StoreBannerProduct
            {
                ProductId = resolvedIds[i],
                SortOrder = i,
            });
        }

        _db.StoreBanners.Add(banner);
        await _db.SaveChangesAsync(cancellationToken);

        return await LoadDtoAsync(banner.Id, cancellationToken)
            ?? throw new InvalidOperationException("Banner could not be loaded after create.");
    }

    public async Task<StoreBannerDto> UpdateAsync(
        Guid storeId,
        Guid bannerId,
        UpsertStoreBannerRequest request,
        CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);

        var banner = await _db.StoreBanners
            .Include(b => b.Store)
            .Include(b => b.Products)
            .FirstOrDefaultAsync(b => b.Id == bannerId && b.StoreId == storeId, cancellationToken)
            ?? throw new InvalidOperationException("Banner not found.");

        var resolvedIds = await ValidateProductIdsAsync(storeId, request.ProductIds, cancellationToken);

        banner.Title = string.IsNullOrWhiteSpace(request.Title) ? null : request.Title.Trim();
        banner.SortOrder = request.SortOrder;
        banner.IsActive = request.IsActive;

        _db.StoreBannerProducts.RemoveRange(banner.Products);
        banner.Products.Clear();
        for (var i = 0; i < resolvedIds.Count; i++)
        {
            banner.Products.Add(new StoreBannerProduct
            {
                BannerId = banner.Id,
                ProductId = resolvedIds[i],
                SortOrder = i,
            });
        }

        await _db.SaveChangesAsync(cancellationToken);
        return await LoadDtoAsync(banner.Id, cancellationToken) ?? ToDto(banner);
    }

    public async Task DeleteAsync(Guid storeId, Guid bannerId, CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);

        var banner = await _db.StoreBanners
            .FirstOrDefaultAsync(b => b.Id == bannerId && b.StoreId == storeId, cancellationToken)
            ?? throw new InvalidOperationException("Banner not found.");

        _db.StoreBanners.Remove(banner);
        await _db.SaveChangesAsync(cancellationToken);
    }

    public Task<IReadOnlyList<StoreBannerDto>> ListActiveForCustomersAsync(
        CancellationToken cancellationToken = default)
        => ListActiveCustomerBannersAsync(storeId: null, take: 10, cancellationToken);

    public async Task<IReadOnlyList<StoreBannerDto>> ListActiveForCustomerStoreAsync(
        Guid storeId,
        CancellationToken cancellationToken = default)
    {
        var storeActive = await _db.Stores.AsNoTracking()
            .AnyAsync(s => s.Id == storeId && s.IsActive, cancellationToken);
        if (!storeActive)
            return Array.Empty<StoreBannerDto>();

        // Store window shows every active poster for that store. Home stays capped separately.
        return await ListActiveCustomerBannersAsync(storeId, take: MaxFreeBannersPerStore, cancellationToken);
    }

    private async Task<IReadOnlyList<StoreBannerDto>> ListActiveCustomerBannersAsync(
        Guid? storeId,
        int take,
        CancellationToken cancellationToken)
    {
        // Lean projection for the customer carousel — skip full Product includes.
        var query = _db.StoreBanners.AsNoTracking()
            .Where(b => b.IsActive && b.Store.IsActive);
        if (storeId is Guid id)
            query = query.Where(b => b.StoreId == id);

        var rows = await query
            .OrderBy(b => b.SortOrder)
            .ThenByDescending(b => b.CreatedAtUtc)
            .Take(take)
            .Select(b => new
            {
                b.Id,
                b.StoreId,
                StoreName = b.Store.Name,
                b.ImageUrl,
                b.Title,
                b.SortOrder,
                b.IsActive,
                b.CreatedAtUtc,
                ProductIds = b.Products
                    .OrderBy(p => p.SortOrder)
                    .Select(p => p.ProductId)
            })
            .ToListAsync(cancellationToken);

        return rows.Select(b =>
        {
            var productIds = b.ProductIds.ToList();
            var linked = productIds
                .Select(pid => new StoreBannerProductDto(pid, string.Empty))
                .ToList();
            return new StoreBannerDto(
                b.Id,
                b.StoreId,
                b.StoreName ?? string.Empty,
                b.ImageUrl,
                b.Title,
                productIds,
                linked,
                b.SortOrder,
                b.IsActive,
                b.CreatedAtUtc);
        }).ToList();
    }

    private async Task<IReadOnlyList<Guid>> ValidateProductIdsAsync(
        Guid storeId,
        IReadOnlyList<Guid>? productIds,
        CancellationToken cancellationToken)
    {
        if (productIds is null || productIds.Count == 0)
            return Array.Empty<Guid>();

        var distinct = productIds.Where(id => id != Guid.Empty).Distinct().ToList();
        if (distinct.Count == 0)
            return Array.Empty<Guid>();

        var valid = await _db.Products.AsNoTracking()
            .Where(p => p.StoreId == storeId && p.IsActive && distinct.Contains(p.Id))
            .Select(p => p.Id)
            .ToListAsync(cancellationToken);

        if (valid.Count != distinct.Count)
            throw new InvalidOperationException("One or more products were not found for this store.");

        // Preserve caller order.
        return distinct.Where(id => valid.Contains(id)).ToList();
    }

    private async Task<StoreBannerDto?> LoadDtoAsync(Guid bannerId, CancellationToken cancellationToken)
    {
        var banner = await _db.StoreBanners.AsNoTracking()
            .Include(b => b.Store)
            .Include(b => b.Products)
                .ThenInclude(p => p.Product)
            .FirstOrDefaultAsync(b => b.Id == bannerId, cancellationToken);
        return banner is null ? null : ToDto(banner);
    }

    private static StoreBannerDto ToDto(StoreBanner b)
    {
        var linked = b.Products
            .Where(p => p.Product is null || p.Product.IsActive)
            .OrderBy(p => p.SortOrder)
            .Select(p => new StoreBannerProductDto(
                p.ProductId,
                p.Product?.Name ?? "Product"))
            .ToList();

        return new StoreBannerDto(
            b.Id,
            b.StoreId,
            b.Store?.Name ?? "",
            b.ImageUrl,
            b.Title,
            linked.Select(p => p.ProductId).ToList(),
            linked,
            b.SortOrder,
            b.IsActive,
            b.CreatedAtUtc);
    }
}
