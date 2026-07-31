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
    private static readonly HashSet<string> AllowedImageContentTypes = new(StringComparer.OrdinalIgnoreCase)
    {
        "image/jpeg",
        "image/jpg",
        "image/png",
        "image/webp",
        "image/gif",
    };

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

    [HttpPost("store-logo")]
    [RequestSizeLimit(5 * 1024 * 1024)]
    public async Task<IActionResult> UploadStoreLogo(IFormFile file, CancellationToken cancellationToken)
    {
        if (file is null || file.Length == 0)
            return BadRequest(new { title = "Logo file is required." });

        var contentType = file.ContentType ?? "";
        var extension = Path.GetExtension(file.FileName ?? "").ToLowerInvariant();
        var looksLikeImage =
            AllowedImageContentTypes.Contains(contentType) ||
            extension is ".jpg" or ".jpeg" or ".png" or ".webp" or ".gif";

        if (!looksLikeImage)
            return BadRequest(new { title = "Upload a JPG, PNG, WEBP, or GIF image." });

        try
        {
            await using var stream = file.OpenReadStream();
            var fileName = string.IsNullOrWhiteSpace(file.FileName) ? "store-logo.png" : file.FileName;
            var profile = await _profile.UploadStoreLogoAsync(stream, fileName, cancellationToken);
            return Ok(profile);
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { title = ex.Message });
        }
    }

    [HttpDelete("store-logo")]
    public async Task<IActionResult> ClearStoreLogo(CancellationToken cancellationToken)
    {
        try
        {
            return Ok(await _profile.ClearStoreLogoAsync(cancellationToken));
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { title = ex.Message });
        }
    }
}
