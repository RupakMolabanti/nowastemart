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
    private readonly IPosterProductCutoutService _cutouts;

    public PostersController(
        IPosterBackgroundService backgrounds,
        IPosterProductCutoutService cutouts)
    {
        _backgrounds = backgrounds;
        _cutouts = cutouts;
    }

    [HttpPost("background")]
    public async Task<ActionResult<PosterBackgroundResponse>> CreateBackground(
        [FromBody] PosterBackgroundRequest request,
        CancellationToken cancellationToken)
    {
        var result = await _backgrounds.GetBackgroundAsync(request, cancellationToken);
        return Ok(result);
    }

    [HttpPost("product-cutout")]
    [RequestSizeLimit(20 * 1024 * 1024)]
    public async Task<ActionResult<PosterProductCutoutResponse>> ExtractProductCutout(
        IFormFile? image,
        [FromForm] string? productName,
        CancellationToken cancellationToken)
    {
        if (image is null || image.Length == 0)
            return BadRequest(new { title = "Product image is required." });

        await using var stream = image.OpenReadStream();
        var result = await _cutouts.ExtractProductAsync(
            stream,
            string.IsNullOrWhiteSpace(image.ContentType) ? "image/png" : image.ContentType,
            productName,
            cancellationToken);

        return Ok(result);
    }
}
