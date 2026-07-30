using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Supermarket.Application.Billing.Interfaces;
using Supermarket.Application.Billing.Models;

namespace Supermarket.Api.Controllers;

[ApiController]
[Route("api/billing")]
[Authorize(Roles = "Owner,Admin")]
public sealed class BillingController : ControllerBase
{
    private readonly IOwnerBillingService _billing;

    public BillingController(IOwnerBillingService billing) => _billing = billing;

    [HttpGet("status")]
    public async Task<ActionResult<StoreBillingStatusDto>> Status(
        [FromQuery] Guid storeId,
        CancellationToken cancellationToken)
    {
        if (storeId == Guid.Empty)
            return BadRequest(new { message = "storeId is required." });

        try
        {
            return Ok(await _billing.GetStatusAsync(storeId, cancellationToken));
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

    [HttpPost("checkout")]
    public async Task<ActionResult<CreateSubscriptionCheckoutResponse>> Checkout(
        [FromBody] CreateSubscriptionCheckoutRequest request,
        CancellationToken cancellationToken)
    {
        try
        {
            return Ok(await _billing.CreateCheckoutAsync(request, cancellationToken));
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

    [HttpPost("portal")]
    public async Task<ActionResult<CreateBillingPortalResponse>> Portal(
        [FromBody] CreateBillingPortalRequest request,
        CancellationToken cancellationToken)
    {
        try
        {
            return Ok(await _billing.CreatePortalAsync(request, cancellationToken));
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