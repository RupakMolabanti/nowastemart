using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Supermarket.Application.Common.Interfaces;

namespace Supermarket.Api.Controllers;

[ApiController]
[Route("api/warmup")]
[AllowAnonymous]
public sealed class WarmupController : ControllerBase
{
    private readonly IApiWarmupService _warmup;

    public WarmupController(IApiWarmupService warmup) => _warmup = warmup;

    /// <summary>
    /// Always On / external keep-alive target. Touches DB + shopper catalogue paths.
    /// Liveness stays on /api/health (no DB) so a slow query cannot recycle the site.
    /// </summary>
    [HttpGet]
    public async Task<IActionResult> Get(CancellationToken cancellationToken)
    {
        var result = await _warmup.WarmAsync(cancellationToken);
        return Ok(new
        {
            status = result.Ok ? "Warm" : "Degraded",
            databaseMs = result.DbMs,
            homeMs = result.HomeMs,
            categoriesMs = result.CategoriesMs,
            error = result.Error,
            utcNow = DateTime.UtcNow
        });
    }
}
