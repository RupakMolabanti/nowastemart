using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Supermarket.Application.Payments.Interfaces;
using Supermarket.Application.Payments.Models;

namespace Supermarket.Api.Controllers;

public sealed record ConnectOnboardBody(string? ReturnUrl = null, string? RefreshUrl = null);

[ApiController]
[Route("api/stores/{storeId:guid}/connect")]
[Authorize(Roles = "Owner,Admin")]
public sealed class ConnectController : ControllerBase
{
    private readonly IStripeConnectService _connect;

    public ConnectController(IStripeConnectService connect) => _connect = connect;

    [HttpGet("status")]
    public async Task<ActionResult<StoreConnectStatusDto>> Status(
        Guid storeId,
        CancellationToken cancellationToken)
    {
        try
        {
            return Ok(await _connect.GetStatusAsync(storeId, cancellationToken));
        }
        catch (UnauthorizedAccessException)
        {
            return Forbid();
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpPost("refresh")]
    public async Task<ActionResult<StoreConnectStatusDto>> Refresh(
        Guid storeId,
        CancellationToken cancellationToken)
    {
        try
        {
            return Ok(await _connect.RefreshStatusAsync(storeId, cancellationToken));
        }
        catch (UnauthorizedAccessException)
        {
            return Forbid();
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpPost("onboard")]
    public async Task<ActionResult<StoreConnectOnboardResponse>> Onboard(
        Guid storeId,
        [FromBody] ConnectOnboardBody? body,
        CancellationToken cancellationToken)
    {
        try
        {
            return Ok(await _connect.StartOnboardingAsync(
                storeId,
                body?.ReturnUrl,
                body?.RefreshUrl,
                cancellationToken));
        }
        catch (UnauthorizedAccessException)
        {
            return Forbid();
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }
}