using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Supermarket.Application.Posters.Interfaces;
using Supermarket.Application.Posters.Models;

namespace Supermarket.Api.Controllers;

[ApiController]
[Route("api/posters")]
[Authorize(Roles = "Owner,Admin")]
public sealed class PostersController : ControllerBase
{
    private readonly IPosterBackgroundService _backgrounds;

    public PostersController(IPosterBackgroundService backgrounds) => _backgrounds = backgrounds;

    [HttpPost("background")]
    public async Task<ActionResult<PosterBackgroundResponse>> CreateBackground(
        [FromBody] PosterBackgroundRequest request,
        CancellationToken cancellationToken)
    {
        var result = await _backgrounds.GetBackgroundAsync(request, cancellationToken);
        return Ok(result);
    }
}
