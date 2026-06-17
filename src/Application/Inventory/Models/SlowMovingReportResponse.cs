namespace Supermarket.Application.Inventory.Models;

public sealed record SlowMovingReportResponse(
    Guid StoreId,
    int LookbackDays,
    IReadOnlyList<SlowMovingItemDto> Items);
