using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Supermarket.Application.PickupVisits.Interfaces;

namespace Supermarket.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize(Roles = "Owner,Admin")]
public sealed class PickupVisitsController : ControllerBase
{
    private readonly IPickupVisitService _pickupVisits;

    public PickupVisitsController(IPickupVisitService pickupVisits) => _pickupVisits = pickupVisits;

    [HttpGet]
    public async Task<IActionResult> ListForStore([FromQuery] Guid storeId, CancellationToken cancellationToken)
        => Ok(await _pickupVisits.ListForStoreAsync(storeId, cancellationToken));
}
