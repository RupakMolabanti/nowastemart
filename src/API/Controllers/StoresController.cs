using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Supermarket.Application.Auth.Interfaces;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Application.Common.Models;
using Supermarket.Application.Stores.Models;
using Supermarket.Application.Suppliers.Interfaces;
using Supermarket.Application.Suppliers.Models;
using Supermarket.Application.Wallet.Interfaces;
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
    private readonly IStoreSupplierService _suppliers;
    private readonly ICustomerWalletService _wallet;

    public StoresController(
        IApplicationDbContext db,
        IStoreScopeService storeScope,
        IStoreProvisioningService storeProvisioning,
        IStoreSupplierService suppliers,
        ICustomerWalletService wallet)
    {
        _db = db;
        _storeScope = storeScope;
        _storeProvisioning = storeProvisioning;
        _suppliers = suppliers;
        _wallet = wallet;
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
        // Offering delivery turns on both store-run and courier options so customers can order
        // even before a courier partner API is connected.
        var offerDelivery = request.StoreDeliveryEnabled || request.ThirdPartyDeliveryEnabled;
        store.StoreDeliveryEnabled = offerDelivery;
        store.ThirdPartyDeliveryEnabled = offerDelivery;
        store.DeliveryRadiusKm = request.DeliveryRadiusKm;
        store.StoreDeliveryFee = Math.Max(0m, request.StoreDeliveryFee);
        store.StoreDeliveryMinOrder = Math.Max(0m, request.StoreDeliveryMinOrder);
        store.StoreDeliveryEtaHours = Math.Max(1, request.StoreDeliveryEtaHours);
        store.ThirdPartyDeliveryEtaHours = Math.Max(1, request.ThirdPartyDeliveryEtaHours);
        store.AllowCashOnDelivery = request.AllowCashOnDelivery;
        store.MinExpiryBufferHoursForDelivery = Math.Max(0, request.MinExpiryBufferHoursForDelivery);
        store.StoreDeliveryDescription = string.IsNullOrWhiteSpace(request.StoreDeliveryDescription)
            ? null
            : request.StoreDeliveryDescription.Trim();

        await _db.SaveChangesAsync(cancellationToken);
        return Ok(ToFulfillmentDto(store));
    }

    [HttpGet("{storeId:guid}/customer-credits")]
    public async Task<IActionResult> ListCustomerCredits(Guid storeId, CancellationToken cancellationToken)
        => Ok(await _wallet.ListStoreCreditsAsync(storeId, cancellationToken));

    [HttpGet("{storeId:guid}/suppliers")]
    public async Task<ActionResult<IReadOnlyList<StoreSupplierDto>>> ListSuppliers(
        Guid storeId,
        CancellationToken cancellationToken)
        => Ok(await _suppliers.ListAsync(storeId, cancellationToken));

    [HttpPost("{storeId:guid}/suppliers")]
    public async Task<ActionResult<StoreSupplierDto>> CreateSupplier(
        Guid storeId,
        [FromBody] CreateStoreSupplierRequest request,
        CancellationToken cancellationToken)
    {
        try
        {
            return Ok(await _suppliers.CreateAsync(storeId, request.Name, cancellationToken));
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { title = ex.Message });
        }
    }

    [HttpPut("{storeId:guid}/suppliers/{supplierId:guid}/invoice-prompt")]
    public async Task<ActionResult<StoreSupplierDto>> UpdateSupplierInvoicePrompt(
        Guid storeId,
        Guid supplierId,
        [FromBody] UpdateStoreSupplierInvoicePromptRequest request,
        CancellationToken cancellationToken)
    {
        try
        {
            return Ok(await _suppliers.UpdateInvoiceReadPromptAsync(
                storeId,
                supplierId,
                request.InvoiceReadPrompt,
                cancellationToken));
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { title = ex.Message });
        }
    }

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
            store.MinExpiryBufferHoursForDelivery,
            store.StoreDeliveryDescription);
}
