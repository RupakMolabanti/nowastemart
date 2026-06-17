using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Supermarket.Application.Auth.Interfaces;
using Supermarket.Application.Comms.Interfaces;
using Supermarket.Application.Comms.Models;

namespace Supermarket.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize(Roles = "Owner,Admin")]
public sealed class CommsController : ControllerBase
{
    private readonly ICommsService _comms;
    private readonly IStoreScopeService _storeScope;

    public CommsController(ICommsService comms, IStoreScopeService storeScope)
    {
        _comms = comms;
        _storeScope = storeScope;
    }

    [HttpPost("broadcast-sale")]
    public async Task<IActionResult> Broadcast([FromBody] SaleBroadcastRequest request, CancellationToken cancellationToken)
    {
        await _storeScope.EnsureCanAccessStoreAsync(request.StoreId, cancellationToken);

        var sent = await _comms.BroadcastSaleAsync(request, cancellationToken);
        return Ok(new { sent.EmailSent, sent.WhatsAppSent });
    }
}
