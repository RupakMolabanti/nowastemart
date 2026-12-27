using Hangfire;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Supermarket.Application.Auth.Interfaces;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Application.Inventory.Interfaces;
using Supermarket.Application.Inventory.Models;
using Supermarket.Infrastructure.Inventory;

namespace Supermarket.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize(Roles = "Owner,Admin")]
public sealed class InventoryController : ControllerBase
{
    private readonly IInventoryService _inventory;
    private readonly IInvoiceParseService _invoiceParse;
    private readonly IInvoiceUsageService _invoiceUsage;
    private readonly IProductImageAutoFillService _productImageAutoFill;
    private readonly IStoreScopeService _storeScope;
    private readonly ICurrentUser _currentUser;
    private readonly IWebHostEnvironment _env;

    public InventoryController(
        IInventoryService inventory,
        IInvoiceParseService invoiceParse,
        IInvoiceUsageService invoiceUsage,
        IProductImageAutoFillService productImageAutoFill,
        IStoreScopeService storeScope,
        ICurrentUser currentUser,
        IWebHostEnvironment env)
    {
        _inventory = inventory;
        _invoiceParse = invoiceParse;
        _invoiceUsage = invoiceUsage;
        _productImageAutoFill = productImageAutoFill;
        _storeScope = storeScope;
        _currentUser = currentUser;
        _env = env;
    }

    [HttpGet("pending-expiry")]
    public async Task<IActionResult> PendingExpiry([FromQuery] Guid storeId, CancellationToken cancellationToken)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);
        return Ok(await _inventory.GetPendingExpiryAsync(storeId, cancellationToken));
    }

    [HttpPost("receive-by-barcode")]
    public async Task<IActionResult> ReceiveByBarcode(
        [FromBody] ReceiveStockByBarcodeRequest request,
        CancellationToken cancellationToken = default)
    {
        var result = await _inventory.ReceiveStockByBarcodeAsync(request, cancellationToken);
        try
        {
            await _productImageAutoFill.TryFillMissingImageAsync(
                request.StoreId,
                result.ProductId,
                cancellationToken);
        }
        catch
        {
            // Restock succeeded — image fill is best-effort.
        }

        return Ok(result);
    }

    /// <summary>
    /// Confirm a restock sheet. Saves all lines to DB only (does not push to WooCommerce).
    /// Export the sheet for your POS, then sync WooCommerce after POS stock is updated.
    /// </summary>
    [HttpPost("receive-batch")]
    public async Task<IActionResult> ReceiveBatch(
        [FromBody] ReceiveStockBatchRequest request,
        CancellationToken cancellationToken = default)
    {
        var result = await _inventory.ReceiveStockBatchAsync(request, cancellationToken);
        if (result.Errors.Count > 0)
            return BadRequest(new { title = "Restock batch failed.", errors = result.Errors });

        return Ok(result);
    }

    /// <summary>
    /// Import invoice buy history for supplier suggestions only — does not increase stock.
    /// Admins may pass ownerEmail (e.g. absupermarket198@gmail.com) instead of storeId.
    /// </summary>
    [HttpPost("buy-history")]
    public async Task<IActionResult> ImportBuyHistory(
        [FromBody] ImportBuyHistoryBatchRequest request,
        CancellationToken cancellationToken = default)
    {
        try
        {
            var result = await _inventory.ImportBuyHistoryBatchAsync(request, cancellationToken);
            if (result.Errors.Count > 0)
                return BadRequest(new { title = "Buy-history import failed.", errors = result.Errors });

            return Ok(result);
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { title = ex.Message });
        }
    }

    /// <summary>Monthly invoice AI reading usage for the store (30 per calendar month UTC).</summary>
    [HttpGet("invoice/usage")]
    public async Task<IActionResult> GetInvoiceUsage(
        [FromQuery] Guid storeId,
        CancellationToken cancellationToken = default)
    {
        try
        {
            return Ok(await _invoiceUsage.GetUsageAsync(storeId, cancellationToken));
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { title = ex.Message });
        }
    }

    /// <summary>
    /// OCR + AI convert a supplier invoice into editable restock lines (preview only — does not save stock).
    /// Uses the selected supplier's InvoiceReadPrompt when set.
    /// </summary>
    [HttpPost("invoice/parse")]
    [RequestSizeLimit(20_000_000)]
    public async Task<IActionResult> ParseInvoice(
        [FromQuery] Guid storeId,
        [FromQuery] string? supplierName,
        IFormFile file,
        CancellationToken cancellationToken = default)
    {
        if (file is null || file.Length == 0)
            return BadRequest(new { title = "An invoice PDF or image file is required." });

        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);

        try
        {
            await using var stream = file.OpenReadStream();
            var result = await _invoiceParse.ParseAsync(
                storeId,
                stream,
                file.FileName,
                supplierName,
                cancellationToken);
            return Ok(result);
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { title = ex.Message });
        }
    }

    /// <summary>
    /// OCR layout extract only (debug / preview). Prefer invoice/parse for restock import.
    /// </summary>
    [HttpPost("invoice/layout-extract")]
    [RequestSizeLimit(20_000_000)]
    public async Task<IActionResult> ExtractInvoiceLayout(
        [FromQuery] Guid storeId,
        [FromQuery] string? supplierName,
        IFormFile file,
        CancellationToken cancellationToken = default)
    {
        if (file is null || file.Length == 0)
            return BadRequest(new { title = "An invoice PDF or image file is required." });

        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);

        try
        {
            await using var stream = file.OpenReadStream();
            var result = await _invoiceParse.ExtractLayoutAsync(
                storeId,
                stream,
                file.FileName,
                supplierName,
                cancellationToken);
            if (!result.OcrConfigured)
                return BadRequest(new { title = result.Warnings.FirstOrDefault() ?? "Invoice image OCR is not configured." });
            return Ok(result);
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { title = ex.Message });
        }
    }

    /// <summary>Deprecated — column mapping removed in favour of AI conversion.</summary>
    [HttpPost("invoice/layout-apply")]
    public async Task<IActionResult> ApplyInvoiceLayout(
        [FromQuery] Guid storeId,
        [FromBody] InvoiceLayoutApplyRequest request,
        CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);

        try
        {
            var result = await _invoiceParse.ApplyLayoutAsync(storeId, request, cancellationToken);
            return Ok(result);
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { title = ex.Message });
        }
    }

    [HttpPost("set-expiry-by-sku")]
    public async Task<IActionResult> SetExpiryBySku([FromBody] SetExpiryBySkuRequest request, CancellationToken cancellationToken)
        => Ok(await _inventory.SetExpiryBySkuAsync(request, cancellationToken));

    [HttpPost("set-expiry-by-barcode")]
    public async Task<IActionResult> SetExpiryByBarcode([FromBody] SetExpiryByBarcodeRequest request, CancellationToken cancellationToken)
        => Ok(await _inventory.SetExpiryByBarcodeAsync(request, cancellationToken));

    [HttpPost("upload")]
    public async Task<IActionResult> Upload(IFormFile file, CancellationToken cancellationToken)
    {
        if (file is null || file.Length == 0)
            return BadRequest("File is required.");

        await using var stream = file.OpenReadStream();
        var result = await _inventory.UploadAsync(stream, file.FileName, cancellationToken);
        return Ok(result);
    }

    [HttpPost("apply-discounts")]
    public async Task<IActionResult> ApplyDiscounts(CancellationToken cancellationToken)
        => Ok(new { updated = await _inventory.ApplyDiscountsAsync(cancellationToken) });

    [HttpPost("override-discount")]
    public async Task<IActionResult> OverrideDiscount([FromBody] DiscountOverrideRequest request, CancellationToken cancellationToken)
    {
        await _inventory.OverrideDiscountAsync(request, cancellationToken);
        return NoContent();
    }

    [HttpPost("set-deal")]
    public async Task<ActionResult<SetProductDealResult>> SetDeal(
        [FromBody] SetProductDealRequest request,
        CancellationToken cancellationToken)
        => Ok(await _inventory.SetProductDealAsync(request, cancellationToken));

    [HttpPost("mark-damaged")]
    public async Task<IActionResult> MarkDamaged([FromBody] MarkDamagedRequest request, CancellationToken cancellationToken)
    {
        await _inventory.MarkDamagedAsync(request, cancellationToken);
        return NoContent();
    }

    [HttpPost("schedule-expiry-alerts")]
    public async Task<IActionResult> ScheduleExpiryAlerts(CancellationToken cancellationToken)
    {
        List<Guid>? storeIds = _storeScope.CanAccessAllStores
            ? null
            : (await _storeScope.GetAccessibleStoreIdsAsync(cancellationToken)).ToList();

        var jobId = _storeScope.CanAccessAllStores
            ? "expiry-alerts-admin"
            : $"expiry-alerts-owner-{_currentUser.UserId}";

        RecurringJob.AddOrUpdate<IInventoryService>(
            jobId + "-morning",
            s => s.ProcessOwnerInventoryAlertsAsync(storeIds, default),
            "0 6 * * *",
            new RecurringJobOptions { TimeZone = AustraliaEasternTime.Zone });
        RecurringJob.AddOrUpdate<IInventoryService>(
            jobId + "-evening",
            s => s.ProcessOwnerInventoryAlertsAsync(storeIds, default),
            "0 21 * * *",
            new RecurringJobOptions { TimeZone = AustraliaEasternTime.Zone });

        return Ok(new { message = "Analytics digests scheduled for 6:00 AM and 9:00 PM Australian Eastern time." });
    }

    [HttpPost("run-owner-inventory-alerts")]
    public async Task<IActionResult> RunOwnerInventoryAlerts(CancellationToken cancellationToken)
    {
        List<Guid>? storeIds = _storeScope.CanAccessAllStores
            ? null
            : (await _storeScope.GetAccessibleStoreIdsAsync(cancellationToken)).ToList();

        var result = await _inventory.ProcessOwnerInventoryAlertsAsync(storeIds, cancellationToken);
        return Ok(new
        {
            expiryAlertsCreated = result.ExpiryAlertsCreated,
            lowStockAlertsCreated = result.LowStockAlertsCreated,
            shelfVacancyAlertsCreated = result.ShelfVacancyAlertsCreated,
            staleAlertsCleared = result.StaleAlertsCleared
        });
    }

    [HttpPost("schedule-slow-moving-alerts")]
    public async Task<IActionResult> ScheduleSlowMovingAlerts(CancellationToken cancellationToken)
    {
        List<Guid>? storeIds = _storeScope.CanAccessAllStores
            ? null
            : (await _storeScope.GetAccessibleStoreIdsAsync(cancellationToken)).ToList();

        var jobId = _storeScope.CanAccessAllStores
            ? "slow-moving-alerts-admin"
            : $"slow-moving-alerts-owner-{_currentUser.UserId}";

        RecurringJob.AddOrUpdate<IInventoryService>(
            jobId,
            s => s.CreateSlowMovingStockAlertsAsync(14, storeIds, default),
            Cron.Daily);

        return Ok(new { message = "Slow-moving stock alerts scheduled." });
    }

    [HttpGet("overview")]
    public async Task<IActionResult> OperationsOverview(CancellationToken cancellationToken)
        => Ok(await _inventory.GetOperationsOverviewAsync(cancellationToken));

    [HttpGet("slow-moving")]
    public async Task<IActionResult> SlowMovingReport(
        [FromQuery] Guid storeId,
        [FromQuery] int days = 14,
        CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);
        return Ok(await _inventory.GetSlowMovingReportAsync(storeId, days, cancellationToken));
    }

    [HttpPost("run-slow-moving-alerts")]
    public async Task<IActionResult> RunSlowMovingAlerts(
        [FromQuery] int days = 14,
        CancellationToken cancellationToken = default)
    {
        List<Guid>? storeIds = _storeScope.CanAccessAllStores
            ? null
            : (await _storeScope.GetAccessibleStoreIdsAsync(cancellationToken)).ToList();

        var created = await _inventory.CreateSlowMovingStockAlertsAsync(days, storeIds, cancellationToken);
        return Ok(new { created });
    }

    /// <summary>Development only — spread test expiry dates across all products (DB only, not POS).</summary>
    [HttpPost("seed-test-expiry")]
    public async Task<IActionResult> SeedTestExpiry([FromQuery] Guid storeId, CancellationToken cancellationToken)
    {
        if (!_env.IsDevelopment())
            return NotFound();

        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);
        var result = await _inventory.SeedTestExpiryDatesAsync(storeId, cancellationToken);
        return Ok(result);
    }

    /// <summary>Reset expiry dates so owners can enter them again (pending expiry / restock).</summary>
    [HttpPost("clear-expiry-data")]
    public async Task<IActionResult> ClearExpiryData([FromQuery] Guid? storeId, CancellationToken cancellationToken)
    {
        if (storeId.HasValue)
            await _storeScope.EnsureCanAccessStoreAsync(storeId.Value, cancellationToken);
        else if (!_storeScope.CanAccessAllStores)
            return Forbid();

        var result = await _inventory.ClearExpiryDataAsync(storeId, cancellationToken);
        return Ok(result);
    }
}
