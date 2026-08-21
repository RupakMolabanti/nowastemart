namespace Supermarket.Application.Banners.Models;

public sealed record StoreBannerDto(
    Guid BannerId,
    Guid StoreId,
    string StoreName,
    string ImageUrl,
    string? Title,
    Guid? ProductId,
    int SortOrder,
    bool IsActive,
    DateTime CreatedAtUtc);

public sealed record UpsertStoreBannerRequest(
    string? Title,
    Guid? ProductId,
    int SortOrder,
    bool IsActive);