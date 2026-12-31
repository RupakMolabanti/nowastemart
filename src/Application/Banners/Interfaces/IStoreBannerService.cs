using Supermarket.Application.Banners.Models;

namespace Supermarket.Application.Banners.Interfaces;

public interface IStoreBannerService
{
    Task<IReadOnlyList<StoreBannerDto>> ListForStoreAsync(Guid storeId, CancellationToken cancellationToken = default);

    Task<StoreBannerDto> CreateAsync(
        Guid storeId,
        Stream imageStream,
        string fileName,
        string? title,
        IReadOnlyList<Guid>? productIds,
        int sortOrder,
        CancellationToken cancellationToken = default);

    Task<StoreBannerDto> CreateFromGeneratedPosterAsync(
        Guid storeId,
        Guid generatedPosterId,
        string? title,
        IReadOnlyList<Guid>? productIds,
        int sortOrder,
        CancellationToken cancellationToken = default);

    Task<StoreBannerDto> UpdateAsync(
        Guid storeId,
        Guid bannerId,
        UpsertStoreBannerRequest request,
        CancellationToken cancellationToken = default);

    Task DeleteAsync(Guid storeId, Guid bannerId, CancellationToken cancellationToken = default);

    Task<IReadOnlyList<StoreBannerDto>> ListActiveForCustomersAsync(CancellationToken cancellationToken = default);

    Task<IReadOnlyList<StoreBannerDto>> ListActiveForCustomerStoreAsync(
        Guid storeId,
        CancellationToken cancellationToken = default);
}
