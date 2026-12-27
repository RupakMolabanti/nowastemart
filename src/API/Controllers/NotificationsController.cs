using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Supermarket.Application.Notifications.Interfaces;
using Supermarket.Domain.Enums;

namespace Supermarket.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize(Roles = "Owner,Admin,Customer")]
public sealed class NotificationsController : ControllerBase
{
    private readonly INotificationService _notifications;

    public NotificationsController(INotificationService notifications) => _notifications = notifications;

    [HttpGet]
    public async Task<IActionResult> List(
        [FromQuery] NotificationType? type,
        [FromQuery] NotificationType[]? types,
        [FromQuery] bool unreadOnly = false,
        [FromQuery] int limit = 50,
        CancellationToken cancellationToken = default)
        => Ok(await _notifications.ListForCurrentUserAsync(type, unreadOnly, limit, cancellationToken, types));

    [HttpGet("unread-counts")]
    public async Task<IActionResult> UnreadCounts(CancellationToken cancellationToken)
        => Ok(await _notifications.UnreadCountsForCurrentUserAsync(cancellationToken));

    [HttpPost("{notificationId:guid}/read")]
    public async Task<IActionResult> MarkRead(Guid notificationId, CancellationToken cancellationToken)
    {
        await _notifications.MarkReadAsync(notificationId, cancellationToken);
        return NoContent();
    }

    [HttpPost("read-all")]
    public async Task<IActionResult> MarkAllRead(
        [FromQuery] NotificationType? type,
        [FromQuery] NotificationType[]? types,
        CancellationToken cancellationToken)
        => Ok(new { updated = await _notifications.MarkAllReadAsync(type, cancellationToken, types) });
}
