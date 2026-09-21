namespace Supermarket.Application.Stores.Models;

public sealed record StoreDayHoursDto(
    string Day,
    bool Closed,
    string? Open,
    string? Close);

public sealed record StoreOpeningHoursDto(
    Guid StoreId,
    string TimeZoneId,
    IReadOnlyList<StoreDayHoursDto> Days);

public sealed record UpdateStoreOpeningHoursRequest(
    string TimeZoneId,
    IReadOnlyList<StoreDayHoursDto> Days);