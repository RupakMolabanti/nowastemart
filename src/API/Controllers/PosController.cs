using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Supermarket.Application.Auth.Interfaces;
using Supermarket.Application.Pos.Interfaces;
using Supermarket.Application.Pos.Models;

namespace Supermarket.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize(Roles = "Owner,Admin")]
public sealed class PosController : ControllerBase
{
    private readonly IPosIntegrationService _pos;
    private readonly IPosCredentialService _credentials;
    private readonly IStoreScopeService _storeScope;

    public PosController(IPosIntegrationService pos, IPosCredentialService credentials, IStoreScopeService storeScope)
    {
        _pos = pos;
        _credentials = credentials;
        _storeScope = storeScope;
    }

    [HttpPost("stores/{storeId:guid}/sales-csv")]
    public async Task<IActionResult> UploadSalesCsv(Guid storeId, IFormFile file, CancellationToken cancellationToken)
    {
        if (file is null || file.Length == 0)
            return BadRequest("File is required.");

        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);

        await using var stream = file.OpenReadStream();
        var result = await _pos.ImportSalesCsvAsync(storeId, stream, cancellationToken);
        return Ok(result);
    }

    /// <summary>
    /// CSV columns: Sku, Quantity, UnitPrice, SoldAt (required). Optional: ProductName/Name, Category.
    /// </summary>
    [HttpPost("stores/{storeId:guid}/sales-csv-by-sku")]
    public async Task<IActionResult> UploadOwnerSalesCsvBySku(
        Guid storeId,
        IFormFile file,
        [FromQuery] DateTime from,
        [FromQuery] DateTime to,
        [FromQuery] bool replaceExisting = true,
        CancellationToken cancellationToken = default)
    {
        if (file is null || file.Length == 0)
            return BadRequest("CSV file is required.");

        if (from == default || to == default)
            return BadRequest("Query parameters 'from' and 'to' are required (sale date range for this upload).");

        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);

        await using var stream = file.OpenReadStream();
        var result = await _pos.ImportOwnerSalesCsvBySkuAsync(
            storeId,
            stream,
            new OwnerSalesCsvImportOptions(from.ToUniversalTime(), to.ToUniversalTime(), replaceExisting),
            cancellationToken);

        return Ok(result);
    }

    [HttpPost("stores/{storeId:guid}/sales-json")]
    public async Task<IActionResult> UploadSalesJson(Guid storeId, [FromBody] PosSalesJsonRequest request, CancellationToken cancellationToken)
    {
        if (request?.Sales is null || request.Sales.Count == 0)
            return BadRequest("Sales rows are required.");

        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);

        var result = await _pos.ImportSalesJsonAsync(storeId, request.Sales, cancellationToken);
        return Ok(result);
    }

    [HttpPost("credentials")]
    public async Task<ActionResult<PosCredentialCreateResponse>> CreateCredential([FromBody] PosCredentialCreateRequest request, CancellationToken cancellationToken)
    {
        await _storeScope.EnsureCanAccessStoreAsync(request.StoreId, cancellationToken);
        var created = await _credentials.CreateAsync(request, cancellationToken);
        return Ok(created);
    }

    [HttpGet("stores/{storeId:guid}/credentials")]
    public async Task<ActionResult<IReadOnlyList<PosCredentialInfo>>> ListCredentials(Guid storeId, CancellationToken cancellationToken)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);
        return Ok(await _credentials.ListByStoreAsync(storeId, cancellationToken));
    }

    [HttpPost("credentials/{credentialId:guid}/revoke")]
    public async Task<IActionResult> RevokeCredential(Guid credentialId, [FromQuery] Guid storeId, CancellationToken cancellationToken)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);
        await _credentials.RevokeAsync(credentialId, cancellationToken);
        return NoContent();
    }

    [AllowAnonymous]
    [HttpPost("external/sales-csv")]
    public async Task<IActionResult> UploadSalesCsvByCredentials(IFormFile file, CancellationToken cancellationToken)
    {
        if (file is null || file.Length == 0)
            return BadRequest("File is required.");

        var apiKey = Request.Headers["X-API-Key"].ToString();
        var apiSecret = Request.Headers["X-API-Secret"].ToString();

        var credential = await _credentials.ValidateAsync(apiKey, apiSecret, cancellationToken);
        if (credential is null || !credential.IsActive || !credential.CanWrite)
            return Unauthorized();

        await using var stream = file.OpenReadStream();
        var result = await _pos.ImportSalesCsvAsync(credential.StoreId, stream, cancellationToken);
        await _credentials.MarkUsedAsync(credential.CredentialId, cancellationToken);

        return Ok(result);
    }

    [AllowAnonymous]
    [HttpPost("external/sales-json")]
    public async Task<IActionResult> UploadSalesJsonByCredentials([FromBody] PosSalesJsonRequest request, CancellationToken cancellationToken)
    {
        if (request?.Sales is null || request.Sales.Count == 0)
            return BadRequest("Sales rows are required.");

        var apiKey = Request.Headers["X-API-Key"].ToString();
        var apiSecret = Request.Headers["X-API-Secret"].ToString();

        var credential = await _credentials.ValidateAsync(apiKey, apiSecret, cancellationToken);
        if (credential is null || !credential.IsActive || !credential.CanWrite)
            return Unauthorized();

        var result = await _pos.ImportSalesJsonAsync(credential.StoreId, request.Sales, cancellationToken);
        await _credentials.MarkUsedAsync(credential.CredentialId, cancellationToken);

        return Ok(result);
    }
}
