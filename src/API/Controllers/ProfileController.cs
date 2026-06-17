using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Supermarket.Application.Profile.Interfaces;
using Supermarket.Application.Profile.Models;

namespace Supermarket.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize(Roles = "Owner,Admin")]
public sealed class ProfileController : ControllerBase
{
    private readonly IOwnerProfileService _profile;

    public ProfileController(IOwnerProfileService profile) => _profile = profile;

    [HttpGet]
    public async Task<IActionResult> Get(CancellationToken cancellationToken)
        => Ok(await _profile.GetForCurrentUserAsync(cancellationToken));

    [HttpPut]
    public async Task<IActionResult> Update(
        [FromBody] UpdateOwnerProfileRequest request,
        CancellationToken cancellationToken)
        => Ok(await _profile.UpdateForCurrentUserAsync(request, cancellationToken));
}
