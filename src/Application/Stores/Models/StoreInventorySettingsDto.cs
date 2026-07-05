namespace Supermarket.Application.Stores.Models;

public sealed record StoreInventorySettingsDto(
    Guid StoreId,
    bool RestockSaveToDatabaseEnabled);

public sealed record UpdateStoreInventorySettingsRequest(
    bool RestockSaveToDatabaseEnabled);
