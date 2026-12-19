using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Supermarket.Application.Delivery.Interfaces;

namespace Supermarket.Api.Controllers;

[ApiController]
[Route("api/doordash")]
public sealed class DoorDashController : ControllerBase
{
    private readonly IDoorDashDriveService _doorDash;

    public DoorDashController(IDoorDashDriveService doorDash) => _doorDash = doorDash;

    [HttpPost("webhook")]
    [AllowAnonymous]
    public async Task<IActionResult> Webhook(CancellationToken cancellationToken)
    {
        if (!_doorDash.IsWebhookAuthorized(Request.Headers.Authorization.FirstOrDefault()))
            return Unauthorized();

        using var reader = new StreamReader(HttpContext.Request.Body);
        var json = await reader.ReadToEndAsync(cancellationToken);
        await _doorDash.ApplyWebhookAsync(json, cancellationToken);
        return Ok();
    }
}
