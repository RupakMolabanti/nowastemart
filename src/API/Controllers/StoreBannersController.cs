using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Supermarket.Application.Banners.Interfaces;
using Supermarket.Application.Banners.Models;

namespace Supermarket.Api.Controllers;

[ApiController]
[Route("api/stores/{storeId:guid}/banners")]
[Authorize(Roles = "Owner,Admin")]
public sealed class StoreBannersController : ControllerBase
{
    private readonly IStoreBannerService _banners;

    public StoreBannersController(IStoreBannerService banners) => _banners = banners;

    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<StoreBannerDto>>> List(
        Guid storeId,
        CancellationToken cancellationToken)
        => Ok(await _banners.ListForStoreAsync(storeId, cancellationToken));

    [HttpPost]
    [RequestSizeLimit(8_000_000)]
    public async Task<ActionResult<StoreBannerDto>> Create(
        Guid storeId,
        IFormFile? image,
        [FromForm] Guid? generatedPosterId,
        [FromForm] string? title,
        [FromForm] List<Guid>? productIds,
        [FromForm] int sortOrder = 0,
        CancellationToken cancellationToken = default)
    {
        if (image is { Length: > 0 })
            return BadRequest(new { message = "App banners can only use a 1:1 poster generated in InfiCart." });

        if (generatedPosterId is null || generatedPosterId == Guid.Empty)
            return BadRequest(new { message = "Generate a 1:1 app poster first, then publish that poster." });

        try
        {
            var dto = await _banners.CreateFromGeneratedPosterAsync(
                storeId,
                generatedPosterId.Value,
                title,
                productIds,
                sortOrder,
                cancellationToken);
            return Ok(dto);
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpPatch("{bannerId:guid}")]
    public async Task<ActionResult<StoreBannerDto>> Update(
        Guid storeId,
        Guid bannerId,
        [FromBody] UpsertStoreBannerRequest request,
        CancellationToken cancellationToken)
    {
        try
        {
            return Ok(await _banners.UpdateAsync(storeId, bannerId, request, cancellationToken));
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpDelete("{bannerId:guid}")]
    public async Task<IActionResult> Delete(
        Guid storeId,
        Guid bannerId,
        CancellationToken cancellationToken)
    {
        try
        {
            await _banners.DeleteAsync(storeId, bannerId, cancellationToken);
            return NoContent();
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }
}
