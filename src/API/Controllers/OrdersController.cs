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

    [HttpGet("ids")]
    public async Task<IActionResult> ListOpenIds(
        [FromQuery] Guid storeId,
        CancellationToken cancellationToken)
        => Ok(await _orders.ListOpenOrderIdsForStoreAsync(storeId, cancellationToken));

    [HttpPatch("{orderId:guid}/status")]
    public async Task<IActionResult> UpdateStatus(
        Guid orderId,
        [FromBody] UpdateOrderStatusRequest request,
        CancellationToken cancellationToken)
    {
        try
        {
            return Ok(await _orders.UpdateStatusAsync(orderId, request, cancellationToken));
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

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

    [HttpGet("returns")]
    public async Task<IActionResult> ListReturns(
        [FromQuery] Guid storeId,
        CancellationToken cancellationToken)
    {
        try
        {
            return Ok(await _orders.ListPendingReturnsAsync(storeId, cancellationToken));
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpPost("returns/{returnRequestId:guid}/approve")]
    public async Task<IActionResult> ApproveReturn(
        Guid returnRequestId,
        [FromBody] ReviewReturnRequest? request,
        CancellationToken cancellationToken)
    {
        try
        {
            return Ok(await _orders.ApproveReturnAsync(
                returnRequestId,
                request ?? new ReviewReturnRequest(null),
                cancellationToken));
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [HttpPost("returns/{returnRequestId:guid}/reject")]
    public async Task<IActionResult> RejectReturn(
        Guid returnRequestId,
        [FromBody] ReviewReturnRequest? request,
        CancellationToken cancellationToken)
    {
        try
        {
            return Ok(await _orders.RejectReturnAsync(
                returnRequestId,
                request ?? new ReviewReturnRequest(null),
                cancellationToken));
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }
}
