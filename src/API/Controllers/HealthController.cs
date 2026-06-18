using MediatR;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Supermarket.Application.Health.Queries.GetHealth;
using Supermarket.Infrastructure.Persistence;

namespace Supermarket.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public sealed class HealthController : ControllerBase
{
    private readonly ISender _sender;
    private readonly ApplicationDbContext _db;

    public HealthController(ISender sender, ApplicationDbContext db)
    {
        _sender = sender;
        _db = db;
    }

    [HttpGet]
    public async Task<ActionResult<HealthDto>> Get(CancellationToken cancellationToken) =>
        Ok(await _sender.Send(new GetHealthQuery(), cancellationToken));

    [HttpGet("db")]
    public async Task<ActionResult> GetDatabase(CancellationToken cancellationToken)
    {
        var canConnect = await _db.Database.CanConnectAsync(cancellationToken);
        if (!canConnect)
            return StatusCode(503, new { status = "Unhealthy", database = "Cannot connect." });

        return Ok(new { status = "Healthy", database = "Connected" });
    }
}