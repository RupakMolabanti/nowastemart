using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;
using Supermarket.Infrastructure.Payments;

namespace Supermarket.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public sealed class PaymentsController : ControllerBase
{
    private readonly StripeOptions _stripe;

    public PaymentsController(IOptions<StripeOptions> stripe) => _stripe = stripe.Value;

    [HttpGet("config")]
    public IActionResult GetConfig()
    {
        if (!_stripe.Enabled || string.IsNullOrWhiteSpace(_stripe.PublishableKey))
            return Ok(new { enabled = false, publishableKey = (string?)null });

        return Ok(new { enabled = true, publishableKey = _stripe.PublishableKey });
    }
}
