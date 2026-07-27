using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Supermarket.Application.Leads.Interfaces;
using Supermarket.Application.Leads.Models;

namespace Supermarket.Api.Controllers;

[ApiController]
[Route("api/public")]
[EnableRateLimiting("public")]
public sealed class PublicLeadsController : ControllerBase
{
    private readonly IOwnerJoinLeadService _leads;

    public PublicLeadsController(IOwnerJoinLeadService leads) => _leads = leads;

    [AllowAnonymous]
    [HttpPost("owner-join")]
    public async Task<ActionResult<OwnerJoinLeadResponse>> OwnerJoin(
        [FromBody] OwnerJoinLeadRequest request,
        CancellationToken cancellationToken)
        => Ok(await _leads.SubmitAsync(request, cancellationToken));
}