using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Supermarket.Application.Auth.Interfaces;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Application.Common.Models;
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
}
