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
    private readonly IPosterGenerationService _posters;
    private readonly IPosterUsageService _posterUsage;
    private readonly IGeneratedAppPosterService _appPosters;

    public PostersController(
        IPosterBackgroundService backgrounds,
        IPosterProductCutoutService cutouts,
        IPosterGenerationService posters,
        IPosterUsageService posterUsage,
        IGeneratedAppPosterService appPosters)
    {
        _backgrounds = backgrounds;
        _cutouts = cutouts;
        _posters = posters;
        _posterUsage = posterUsage;
        _appPosters = appPosters;
    }

    /// <summary>Monthly AI poster usage for the store (90 per calendar month UTC).</summary>
    [HttpGet("usage")]
    public async Task<IActionResult> GetUsage(
        [FromQuery] Guid storeId,
        CancellationToken cancellationToken = default)
    {
        try
        {
            return Ok(await _posterUsage.GetUsageAsync(storeId, cancellationToken));
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { title = ex.Message });
        }
    }

    [HttpPost("background")]
    public async Task<ActionResult<PosterBackgroundResponse>> CreateBackground(
        [FromBody] PosterBackgroundRequest request,
        CancellationToken cancellationToken)
    {
        var result = await _backgrounds.GetBackgroundAsync(request, cancellationToken);
        return Ok(result);
    }

    [HttpPost("generate")]
    [RequestSizeLimit(20 * 1024 * 1024)]
    public async Task<IActionResult> GeneratePoster(
        [FromQuery] Guid storeId,
        [FromForm] string productName,
        [FromForm] decimal originalPrice,
        [FromForm] decimal? salePrice,
        [FromForm] string offerType,
        [FromForm] string storeName,
        [FromForm] string? storeAddress,
        [FromForm] string? validUntil,
        [FromForm] string? issueDescription,
        [FromForm] string? customMessage,
        [FromForm] bool showDiscountPercent,
        [FromForm] int? discountPercent,
        [FromForm] bool regenerate,
        [FromForm] string? format,
        IFormFile? image,
        CancellationToken cancellationToken)
    {
        if (storeId == Guid.Empty)
            return BadRequest(new { title = "storeId is required." });

        try
        {
            await _posterUsage.TryConsumeAsync(storeId, cancellationToken);
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { title = ex.Message });
        }

        Stream? imageStream = null;
        string? contentType = null;
        if (image is { Length: > 0 })
        {
            imageStream = image.OpenReadStream();
            contentType = string.IsNullOrWhiteSpace(image.ContentType) ? "image/png" : image.ContentType;
        }

        var request = new PosterGenerationRequest
        {
            ProductName = productName,
            OriginalPrice = originalPrice,
            SalePrice = salePrice,
            OfferType = offerType,
            StoreName = storeName,
            StoreAddress = storeAddress,
            ValidUntil = validUntil,
            IssueDescription = issueDescription,
            CustomMessage = customMessage,
            ShowDiscountPercent = showDiscountPercent,
            DiscountPercent = discountPercent,
            Regenerate = regenerate,
            Format = format ?? "social",
        };

        var result = await _posters.GenerateAsync(request, imageStream, contentType, cancellationToken);
        if (string.Equals(result.Format, "app", StringComparison.OrdinalIgnoreCase)
            && !string.IsNullOrWhiteSpace(result.ImageBase64))
        {
            result.GeneratedPosterId = await _appPosters.SaveAsync(
                storeId,
                result.ImageBase64,
                productName,
                cancellationToken);
        }

        var usage = await _posterUsage.GetUsageAsync(storeId, cancellationToken);
        return Ok(new
        {
            result.ImageBase64,
            result.AiEnabled,
            result.Message,
            result.GeneratedPosterId,
            result.Format,
            postersRemaining = usage.Remaining,
            postersLimit = usage.Limit,
            postersUsed = usage.Used,
        });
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
