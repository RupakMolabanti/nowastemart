namespace Supermarket.Application.Stores.Models;

public sealed record StoreFulfillmentSettingsDto(
    Guid StoreId,
    bool PickupEnabled,
    bool StoreDeliveryEnabled,
    bool ThirdPartyDeliveryEnabled,
    double DeliveryRadiusKm,
    decimal StoreDeliveryFee,
    decimal StoreDeliveryMinOrder,
    IReadOnlyList<DeliveryFeeTierSettingDto> DeliveryFeeTiers,
    int StoreDeliveryEtaHours,
    int ThirdPartyDeliveryEtaHours,
    bool AllowCashOnDelivery,
    int MinExpiryBufferHoursForDelivery,
    string? StoreDeliveryDescription,
    string? DeliveryByLocalTime);

public sealed record DeliveryFeeTierSettingDto(decimal? UpToAmount, decimal Fee);

public sealed record UpdateStoreFulfillmentSettingsRequest(
    bool PickupEnabled,
    bool StoreDeliveryEnabled,
    bool ThirdPartyDeliveryEnabled,
    double DeliveryRadiusKm,
    decimal StoreDeliveryFee,
    decimal StoreDeliveryMinOrder,
    IReadOnlyList<DeliveryFeeTierSettingDto>? DeliveryFeeTiers,
    int StoreDeliveryEtaHours,
    int ThirdPartyDeliveryEtaHours,
    bool AllowCashOnDelivery,
    int MinExpiryBufferHoursForDelivery,
    string? StoreDeliveryDescription,
    string? DeliveryByLocalTime);