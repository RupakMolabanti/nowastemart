using MediatR;
using Microsoft.AspNetCore.Mvc;
using Supermarket.Application.Health.Queries.GetHealth;

namespace Supermarket.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public sealed class HealthController : ControllerBase
{
    private readonly ISender _sender;

    public HealthController(ISender sender) => _sender = sender;

    [HttpGet]
    public async Task<ActionResult<HealthDto>> Get(CancellationToken cancellationToken) =>
        Ok(await _sender.Send(new GetHealthQuery(), cancellationToken));
}