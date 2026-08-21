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
        Guid? productId,
        int sortOrder,
        CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);

        var store = await _db.Stores.AsNoTracking()
            .FirstOrDefaultAsync(s => s.Id == storeId && s.IsActive, cancellationToken)
            ?? throw new InvalidOperationException("Store not found.");

        var count = await _db.StoreBanners.CountAsync(b => b.StoreId == storeId, cancellationToken);
        if (count >= MaxFreeBannersPerStore)
            throw new InvalidOperationException(
                $"You can promote up to {MaxFreeBannersPerStore} banners for free. Remove one to add another.");

        if (productId is Guid pid)
        {
            var ok = await _db.Products.AsNoTracking()
                .AnyAsync(p => p.Id == pid && p.StoreId == storeId && p.IsActive, cancellationToken);
            if (!ok)
                throw new InvalidOperationException("Product not found for this store.");
        }

        var imageUrl = await _images.UploadStoreBannerAsync(imageStream, fileName, cancellationToken);
        var banner = new StoreBanner
        {
            StoreId = storeId,
            ImageUrl = imageUrl,
            Title = string.IsNullOrWhiteSpace(title) ? null : title.Trim(),
            ProductId = productId,
            SortOrder = sortOrder,
            IsActive = true,
            IsPaidPromotion = false,
        };
        _db.StoreBanners.Add(banner);
        await _db.SaveChangesAsync(cancellationToken);

        banner.Store = store;
        return ToDto(banner);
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
            .FirstOrDefaultAsync(b => b.Id == bannerId && b.StoreId == storeId, cancellationToken)
            ?? throw new InvalidOperationException("Banner not found.");

        if (request.ProductId is Guid pid)
        {
            var ok = await _db.Products.AsNoTracking()
                .AnyAsync(p => p.Id == pid && p.StoreId == storeId && p.IsActive, cancellationToken);
            if (!ok)
                throw new InvalidOperationException("Product not found for this store.");
        }

        banner.Title = string.IsNullOrWhiteSpace(request.Title) ? null : request.Title.Trim();
        banner.ProductId = request.ProductId;
        banner.SortOrder = request.SortOrder;
        banner.IsActive = request.IsActive;
        await _db.SaveChangesAsync(cancellationToken);
        return ToDto(banner);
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

    public async Task<IReadOnlyList<StoreBannerDto>> ListActiveForCustomersAsync(
        CancellationToken cancellationToken = default)
    {
        var rows = await _db.StoreBanners.AsNoTracking()
            .Include(b => b.Store)
            .Where(b => b.IsActive && b.Store.IsActive)
            .OrderBy(b => b.SortOrder)
            .ThenByDescending(b => b.CreatedAtUtc)
            .Take(30)
            .ToListAsync(cancellationToken);
        return rows.Select(ToDto).ToList();
    }

    private static StoreBannerDto ToDto(StoreBanner b) =>
        new(
            b.Id,
            b.StoreId,
            b.Store?.Name ?? "",
            b.ImageUrl,
            b.Title,
            b.ProductId,
            b.SortOrder,
            b.IsActive,
            b.CreatedAtUtc);
}