using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Supermarket.Application.Orders.Interfaces;
using Supermarket.Application.Orders.Models;
using Supermarket.Domain.Enums;

namespace Supermarket.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize(Roles = "Owner,Admin")]
public sealed class OrdersController : ControllerBase
{
    private readonly IOrderService _orders;

    public OrdersController(IOrderService orders) => _orders = orders;

    [HttpGet]
    public async Task<IActionResult> ListForStore(
        [FromQuery] Guid storeId,
        [FromQuery] FulfillmentType? fulfillmentType,
        [FromQuery] OrderStatus? status,
        CancellationToken cancellationToken)
        => Ok(await _orders.ListForStoreAsync(storeId, fulfillmentType, status, cancellationToken));

    [HttpPatch("{orderId:guid}/status")]
    public async Task<IActionResult> UpdateStatus(
        Guid orderId,
        [FromBody] UpdateOrderStatusRequest request,
        CancellationToken cancellationToken)
        => Ok(await _orders.UpdateStatusAsync(orderId, request, cancellationToken));

    [HttpPost("{orderId:guid}/payment")]
    public async Task<IActionResult> MarkPayment(
        Guid orderId,
        [FromBody] MarkOrderPaymentRequest request,
        CancellationToken cancellationToken)
        => Ok(await _orders.MarkPaymentReceivedAsync(orderId, request, cancellationToken));

    [HttpPost("{orderId:guid}/unavailable")]
    public async Task<IActionResult> MarkUnavailable(
        Guid orderId,
        [FromBody] MarkOrderUnavailableRequest request,
        CancellationToken cancellationToken)
    {
        try
        {
            return Ok(await _orders.MarkUnavailableAsync(orderId, request, cancellationToken));
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }
}
