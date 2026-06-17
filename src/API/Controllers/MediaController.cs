using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Supermarket.Application.Common.Interfaces;

namespace Supermarket.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize(Roles = "Owner,Admin")]
public sealed class MediaController : ControllerBase
{
    private readonly IImageStorageService _imageStorage;

    public MediaController(IImageStorageService imageStorage) => _imageStorage = imageStorage;

    [HttpPost("product-image")]
    public async Task<IActionResult> UploadProductImage(IFormFile file, CancellationToken cancellationToken)
    {
        if (file is null || file.Length == 0)
            return BadRequest("File is required.");

        await using var stream = file.OpenReadStream();
        var url = await _imageStorage.UploadProductImageAsync(stream, file.FileName, cancellationToken);
        return Ok(new { imageUrl = url });
    }
}