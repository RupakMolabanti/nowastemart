namespace Supermarket.Application.Banners.Models;

public sealed record StoreBannerProductDto(
    Guid ProductId,
    string ProductName);

public sealed record StoreBannerDto(
    Guid BannerId,
    Guid StoreId,
    string StoreName,
    string ImageUrl,
    string? Title,
    IReadOnlyList<Guid> ProductIds,
    IReadOnlyList<StoreBannerProductDto> LinkedProducts,
    int SortOrder,
    bool IsActive,
    DateTime CreatedAtUtc);

public sealed record UpsertStoreBannerRequest(
    string? Title,
    IReadOnlyList<Guid>? ProductIds,
    int SortOrder,
    bool IsActive);
