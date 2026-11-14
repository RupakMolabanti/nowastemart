using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Supermarket.Application.Auth.Interfaces;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Application.Common.Models;
using Supermarket.Application.Orders;
using Supermarket.Application.Stores.Models;
using Supermarket.Application.Suppliers.Interfaces;
using Supermarket.Application.Suppliers.Models;
using Supermarket.Application.Wallet.Interfaces;
using Supermarket.Domain.Entities;
using Supermarket.Infrastructure.Stores;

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
        // Offering delivery enables store-run delivery only. Courier is deferred.
        var offerDelivery = request.StoreDeliveryEnabled || request.ThirdPartyDeliveryEnabled;
        store.StoreDeliveryEnabled = offerDelivery;
        store.ThirdPartyDeliveryEnabled = false;
        store.DeliveryRadiusKm = request.DeliveryRadiusKm;
        store.StoreDeliveryFee = Math.Max(0m, request.StoreDeliveryFee);
        store.StoreDeliveryMinOrder = Math.Max(0m, request.StoreDeliveryMinOrder);
        store.StoreDeliveryEtaHours = Math.Max(1, request.StoreDeliveryEtaHours);
        store.ThirdPartyDeliveryEtaHours = Math.Max(1, request.ThirdPartyDeliveryEtaHours);
        store.AllowCashOnDelivery = request.AllowCashOnDelivery;
        store.MinExpiryBufferHoursForDelivery = 0;
        store.StoreDeliveryDescription = string.IsNullOrWhiteSpace(request.StoreDeliveryDescription)
            ? null
            : request.StoreDeliveryDescription.Trim();
        if (!DeliveryPromise.TryParseClock(request.DeliveryByLocalTime, out var deliverBy))
            return BadRequest(new { title = "Enter a delivery time like 16:00." });
        store.DeliveryByLocalTime = deliverBy;

        var tierDtos = (request.DeliveryFeeTiers ?? [])
            .Select(t => new DeliveryFeeTierDto(t.UpToAmount, t.Fee))
            .ToList();
        try
        {
            DeliveryFeeTiers.Validate(store.StoreDeliveryMinOrder, tierDtos, offerDelivery);
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { title = ex.Message });
        }

        store.DeliveryFeeTiersJson = DeliveryFeeTiers.Serialize(tierDtos);
        // Keep flat fee in sync with the lowest-order (first) tier for older clients.
        var normalizedTiers = DeliveryFeeTiers.Normalize(tierDtos);
        if (normalizedTiers.Count > 0)
            store.StoreDeliveryFee = normalizedTiers[0].Fee;

        await _db.SaveChangesAsync(cancellationToken);
        return Ok(ToFulfillmentDto(store));
    }

    [HttpGet("{storeId:guid}/hours")]
    public async Task<ActionResult<StoreOpeningHoursDto>> GetOpeningHours(
        Guid storeId,
        CancellationToken cancellationToken)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);

        var store = await _db.Stores.AsNoTracking()
            .FirstOrDefaultAsync(s => s.Id == storeId && s.IsActive, cancellationToken);

        return store is null ? NotFound() : Ok(ToOpeningHoursDto(store));
    }

    [HttpPatch("{storeId:guid}/hours")]
    public async Task<ActionResult<StoreOpeningHoursDto>> UpdateOpeningHours(
        Guid storeId,
        [FromBody] UpdateStoreOpeningHoursRequest request,
        CancellationToken cancellationToken)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);

        var store = await _db.Stores
            .FirstOrDefaultAsync(s => s.Id == storeId && s.IsActive, cancellationToken);

        if (store is null)
            return NotFound();

        if (request.Days is null || request.Days.Count != 7)
            return BadRequest(new { title = "Provide hours for all 7 days (Monday–Sunday)." });

        try
        {
            store.OpeningHoursJson = SerializeOpeningHours(request.Days);
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { title = ex.Message });
        }

        store.TimeZoneId = string.IsNullOrWhiteSpace(request.TimeZoneId)
            ? StoreHoursEvaluator.DefaultTimeZoneId
            : request.TimeZoneId.Trim();

        await _db.SaveChangesAsync(cancellationToken);
        return Ok(ToOpeningHoursDto(store));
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

    private static StoreFulfillmentSettingsDto ToFulfillmentDto(Store store)
    {
        var tiers = DeliveryFeeTiers.Parse(store.DeliveryFeeTiersJson);
        if (tiers.Count == 0 && store.StoreDeliveryFee >= 0m)
        {
            // Legacy flat fee → single open-ended tier for the owner editor.
            tiers = [new DeliveryFeeTierDto(null, Math.Max(0m, store.StoreDeliveryFee))];
        }

        return new(
            store.Id,
            store.PickupEnabled,
            store.StoreDeliveryEnabled,
            store.ThirdPartyDeliveryEnabled,
            store.DeliveryRadiusKm,
            store.StoreDeliveryFee,
            store.StoreDeliveryMinOrder,
            tiers.Select(t => new DeliveryFeeTierSettingDto(t.UpToAmount, t.Fee)).ToList(),
            store.StoreDeliveryEtaHours,
            store.ThirdPartyDeliveryEtaHours,
            store.AllowCashOnDelivery,
            store.MinExpiryBufferHoursForDelivery,
            store.StoreDeliveryDescription,
            DeliveryPromise.FormatClock(store.DeliveryByLocalTime));
    }

    private static readonly string[] DayKeys =
    [
        "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"
    ];

    private static StoreOpeningHoursDto ToOpeningHoursDto(Store store)
    {
        var weekly = StoreHoursEvaluator.GetWeeklyHours(store.OpeningHoursJson);
        var days = new List<StoreDayHoursDto>(7);
        for (var i = 0; i < 7; i++)
        {
            var dayLabel = weekly[i].Day;
            var map = ParseStoredDay(store.OpeningHoursJson, DayKeys[i]);
            days.Add(map.Closed
                ? new StoreDayHoursDto(dayLabel, true, null, null)
                : new StoreDayHoursDto(dayLabel, false, map.Open, map.Close));
        }

        return new StoreOpeningHoursDto(
            store.Id,
            string.IsNullOrWhiteSpace(store.TimeZoneId)
                ? StoreHoursEvaluator.DefaultTimeZoneId
                : store.TimeZoneId,
            days);
    }

    private static (bool Closed, string? Open, string? Close) ParseStoredDay(string? json, string dayKey)
    {
        var source = string.IsNullOrWhiteSpace(json)
            ? StoreHoursEvaluator.DefaultOpeningHoursJson
            : json.Trim();
        try
        {
            using var doc = JsonDocument.Parse(source);
            if (!doc.RootElement.TryGetProperty(dayKey, out var el)
                && !doc.RootElement.TryGetProperty(char.ToUpperInvariant(dayKey[0]) + dayKey[1..], out el))
            {
                // Case-insensitive scan
                el = default;
                foreach (var prop in doc.RootElement.EnumerateObject())
                {
                    if (prop.Name.Equals(dayKey, StringComparison.OrdinalIgnoreCase))
                    {
                        el = prop.Value;
                        break;
                    }
                }

                if (el.ValueKind == JsonValueKind.Undefined)
                    return (true, null, null);
            }

            if (el.ValueKind == JsonValueKind.String)
            {
                var raw = el.GetString()?.Trim() ?? "";
                if (raw.Equals("closed", StringComparison.OrdinalIgnoreCase) || string.IsNullOrWhiteSpace(raw))
                    return (true, null, null);
                var parts = raw.Split('-', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries);
                if (parts.Length == 2)
                    return (false, parts[0], parts[1]);
                return (true, null, null);
            }

            if (el.ValueKind == JsonValueKind.Object)
            {
                if (el.TryGetProperty("closed", out var closed) && closed.ValueKind == JsonValueKind.True)
                    return (true, null, null);
                var open = el.TryGetProperty("open", out var o) ? o.GetString() : null;
                var close = el.TryGetProperty("close", out var c) ? c.GetString() : null;
                if (string.IsNullOrWhiteSpace(open) || string.IsNullOrWhiteSpace(close))
                    return (true, null, null);
                return (false, open, close);
            }
        }
        catch
        {
            // fall through
        }

        return (true, null, null);
    }

    private static string SerializeOpeningHours(IReadOnlyList<StoreDayHoursDto> days)
    {
        var map = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        for (var i = 0; i < 7; i++)
        {
            var day = days[i];
            var key = DayKeys[i];
            if (day.Closed)
            {
                map[key] = "closed";
                continue;
            }

            var open = (day.Open ?? "").Trim();
            var close = (day.Close ?? "").Trim();
            if (open.Length != 5 || close.Length != 5 || open[2] != ':' || close[2] != ':')
                throw new InvalidOperationException($"{day.Day}: use HH:mm times (e.g. 08:00).");
            if (string.CompareOrdinal(close, open) <= 0)
                throw new InvalidOperationException($"{day.Day}: close time must be after open time.");
            map[key] = $"{open}-{close}";
        }

        return JsonSerializer.Serialize(map);
    }
}
