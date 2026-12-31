using Supermarket.Application.Auth.Interfaces;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Application.Posters.Interfaces;
using Supermarket.Domain.Entities;

namespace Supermarket.Infrastructure.Posters;

public sealed class GeneratedAppPosterService : IGeneratedAppPosterService
{
    private readonly IApplicationDbContext _db;
    private readonly IStoreScopeService _storeScope;
    private readonly IImageStorageService _images;

    public GeneratedAppPosterService(
        IApplicationDbContext db,
        IStoreScopeService storeScope,
        IImageStorageService images)
    {
        _db = db;
        _storeScope = storeScope;
        _images = images;
    }

    public async Task<Guid> SaveAsync(
        Guid storeId,
        string imageBase64,
        string? productName,
        CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);

        var bytes = Convert.FromBase64String(imageBase64);
        await using var stream = new MemoryStream(bytes);
        var imageUrl = await _images.UploadStoreBannerAsync(stream, "app-poster.png", cancellationToken);

        var poster = new GeneratedAppPoster
        {
            StoreId = storeId,
            ImageUrl = imageUrl,
            ProductName = string.IsNullOrWhiteSpace(productName) ? null : productName.Trim(),
        };
        _db.GeneratedAppPosters.Add(poster);
        await _db.SaveChangesAsync(cancellationToken);
        return poster.Id;
    }
}
