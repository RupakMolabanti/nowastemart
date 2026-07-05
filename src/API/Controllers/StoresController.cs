using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Supermarket.Application.Auth.Interfaces;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Application.Common.Models;
using Supermarket.Application.Stores.Models;
using Supermarket.Domain.Entities;

namespace Supermarket.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize(Roles = "Owner,Admin")]
public sealed class StoresController : ControllerBase
{
    private readonly IApplicationDbContext _db;
    private readonly IStoreScopeService _storeScope;
    private readonly IStoreProvisioningService _storeProvisioning;

    public StoresController(
        IApplicationDbContext db,
        IStoreScopeService storeScope,
        IStoreProvisioningService storeProvisioning)
    {
        _db = db;
        _storeScope = storeScope;
        _storeProvisioning = storeProvisioning;
    }

    [HttpGet]
    public async Task<ActionResult<List<StoreSelectionDto>>> GetAccessibleStores(CancellationToken cancellationToken)
    {
        IQueryable<Store> query = _db.Stores.AsNoTracking().Where(s => s.IsActive);

        if (!_storeScope.CanAccessAllStores)
        {
            var ids = (await _storeScope.GetAccessibleStoreIdsAsync(cancellationToken)).ToList();
            query = query.Where(s => ids.Contains(s.Id));
        }

        var stores = await query
            .Select(s => new StoreSelectionDto(
                s.Id,
                s.Name,
                s.City,
                s.AddressLine1,
                s.PostalCode,
                s.PhoneNumber,
                s.LogoUrl,
                s.Latitude,
                s.Longitude))
            .ToListAsync(cancellationToken);

        return Ok(stores);
    }

    [HttpPost]
    [Authorize(Roles = "Owner")]
    public async Task<ActionResult<StoreSelectionDto>> CreateStore(
        [FromBody] CreateStoreRequest request,
        CancellationToken cancellationToken)
        => Ok(await _storeProvisioning.CreateForCurrentOwnerAsync(request, cancellationToken));

    [HttpGet("{storeId:guid}/summary")]
    public async Task<ActionResult<StoreSelectionDto>> GetStoreSummary(Guid storeId, CancellationToken cancellationToken)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);

        var store = await _db.Stores.AsNoTracking()
            .FirstOrDefaultAsync(s => s.Id == storeId && s.IsActive, cancellationToken);

        return store is null
            ? NotFound()
            : Ok(new StoreSelectionDto(
                store.Id,
                store.Name,
                store.City,
                store.AddressLine1,
                store.PostalCode,
                store.PhoneNumber,
                store.LogoUrl,
                store.Latitude,
                store.Longitude));
    }

    [HttpGet("{storeId:guid}/fulfillment")]
    public async Task<ActionResult<StoreFulfillmentSettingsDto>> GetFulfillmentSettings(
        Guid storeId,
        CancellationToken cancellationToken)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);

        var store = await _db.Stores.AsNoTracking()
            .FirstOrDefaultAsync(s => s.Id == storeId && s.IsActive, cancellationToken);

        return store is null ? NotFound() : Ok(ToFulfillmentDto(store));
    }

    [HttpPatch("{storeId:guid}/fulfillment")]
    public async Task<ActionResult<StoreFulfillmentSettingsDto>> UpdateFulfillmentSettings(
        Guid storeId,
        [FromBody] UpdateStoreFulfillmentSettingsRequest request,
        CancellationToken cancellationToken)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);

        var store = await _db.Stores
            .FirstOrDefaultAsync(s => s.Id == storeId && s.IsActive, cancellationToken);

        if (store is null)
            return NotFound();

        store.PickupEnabled = request.PickupEnabled;
        store.StoreDeliveryEnabled = request.StoreDeliveryEnabled;
        store.ThirdPartyDeliveryEnabled = request.ThirdPartyDeliveryEnabled;
        store.DeliveryRadiusKm = request.DeliveryRadiusKm;
        store.StoreDeliveryFee = request.StoreDeliveryFee;
        store.StoreDeliveryMinOrder = request.StoreDeliveryMinOrder;
        store.StoreDeliveryEtaHours = Math.Max(1, request.StoreDeliveryEtaHours);
        store.ThirdPartyDeliveryEtaHours = Math.Max(1, request.ThirdPartyDeliveryEtaHours);
        store.AllowCashOnDelivery = request.AllowCashOnDelivery;
        store.MinExpiryBufferHoursForDelivery = Math.Max(0, request.MinExpiryBufferHoursForDelivery);

        await _db.SaveChangesAsync(cancellationToken);
        return Ok(ToFulfillmentDto(store));
    }

    [HttpGet("{storeId:guid}/inventory")]
    public async Task<ActionResult<StoreInventorySettingsDto>> GetInventorySettings(
        Guid storeId,
        CancellationToken cancellationToken)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);

        var store = await _db.Stores.AsNoTracking()
            .FirstOrDefaultAsync(s => s.Id == storeId && s.IsActive, cancellationToken);

        return store is null ? NotFound() : Ok(ToInventoryDto(store));
    }

    [HttpPatch("{storeId:guid}/inventory")]
    public async Task<ActionResult<StoreInventorySettingsDto>> UpdateInventorySettings(
        Guid storeId,
        [FromBody] UpdateStoreInventorySettingsRequest request,
        CancellationToken cancellationToken)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);

        var store = await _db.Stores
            .FirstOrDefaultAsync(s => s.Id == storeId && s.IsActive, cancellationToken);

        if (store is null)
            return NotFound();

        store.RestockSaveToDatabaseEnabled = request.RestockSaveToDatabaseEnabled;
        await _db.SaveChangesAsync(cancellationToken);
        return Ok(ToInventoryDto(store));
    }

    private static StoreInventorySettingsDto ToInventoryDto(Store store) =>
        new(store.Id, store.RestockSaveToDatabaseEnabled);

    private static StoreFulfillmentSettingsDto ToFulfillmentDto(Store store) =>
        new(
            store.Id,
            store.PickupEnabled,
            store.StoreDeliveryEnabled,
            store.ThirdPartyDeliveryEnabled,
            store.DeliveryRadiusKm,
            store.StoreDeliveryFee,
            store.StoreDeliveryMinOrder,
            store.StoreDeliveryEtaHours,
            store.ThirdPartyDeliveryEtaHours,
            store.AllowCashOnDelivery,
            store.MinExpiryBufferHoursForDelivery);
}
