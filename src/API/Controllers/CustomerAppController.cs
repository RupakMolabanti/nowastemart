using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Supermarket.Api.Controllers;

[ApiController]
[Route("api/customer/app")]
public sealed class CustomerAppController : ControllerBase
{
    private readonly IConfiguration _configuration;

    public CustomerAppController(IConfiguration configuration) => _configuration = configuration;

    /// <summary>
    /// Minimum store builds the customer app must be on.
    /// Raise these only after the new build is live on both the Play Store and the App Store.
    /// A value of 0 means the app does not force an update.
    /// </summary>
    [AllowAnonymous]
    [HttpGet("required-version")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public ActionResult<CustomerAppRequiredVersionDto> RequiredVersion()
    {
        var section = _configuration.GetSection("CustomerApp");
        return Ok(new CustomerAppRequiredVersionDto(
            ReadMinimum(section["AndroidMinimumVersionCode"]),
            ReadMinimum(section["IosMinimumBuildNumber"]),
            section["AndroidStoreUrl"] ?? "https://play.google.com/store/apps/details?id=com.nowastemart.customer",
            section["IosStoreUrl"] ?? "https://apps.apple.com/app/id6822622580"));
    }

    private static int ReadMinimum(string? value) =>
        int.TryParse(value, out var parsed) && parsed > 0 ? parsed : 0;
}

public sealed record CustomerAppRequiredVersionDto(
    int AndroidMinimumVersionCode,
    int IosMinimumBuildNumber,
    string AndroidStoreUrl,
    string IosStoreUrl);
