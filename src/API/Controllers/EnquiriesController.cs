using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Supermarket.Application.Enquiries.Interfaces;
using Supermarket.Application.Enquiries.Models;
using Supermarket.Domain.Enums;

namespace Supermarket.Api.Controllers;

[ApiController]
[Route("api/enquiries")]
[Authorize(Roles = "Owner,Admin")]
public sealed class EnquiriesController : ControllerBase
{
    private readonly IStoreEnquiryService _enquiries;

    public EnquiriesController(IStoreEnquiryService enquiries) => _enquiries = enquiries;

    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<StoreEnquiryDto>>> List(
        [FromQuery] Guid storeId,
        [FromQuery] EnquiryStatus? status,
        CancellationToken cancellationToken)
        => Ok(await _enquiries.ListForStoreAsync(storeId, status, cancellationToken));

    [HttpGet("ids")]
    public async Task<ActionResult<IReadOnlyList<Guid>>> ListIds(
        [FromQuery] Guid storeId,
        CancellationToken cancellationToken)
        => Ok(await _enquiries.ListIdsForStoreAsync(storeId, cancellationToken));

    [HttpGet("open-count")]
    public async Task<IActionResult> OpenCount(
        [FromQuery] Guid storeId,
        CancellationToken cancellationToken)
        => Ok(new { open = await _enquiries.CountOpenForStoreAsync(storeId, cancellationToken) });

    [HttpPost("{enquiryId:guid}/reply")]
    public async Task<ActionResult<StoreEnquiryDto>> Reply(
        Guid enquiryId,
        [FromBody] ReplyEnquiryRequest request,
        CancellationToken cancellationToken)
        => Ok(await _enquiries.ReplyAsync(enquiryId, request, cancellationToken));

    [HttpPost("{enquiryId:guid}/close")]
    public async Task<ActionResult<StoreEnquiryDto>> Close(
        Guid enquiryId,
        CancellationToken cancellationToken)
        => Ok(await _enquiries.CloseAsync(enquiryId, cancellationToken));
}
