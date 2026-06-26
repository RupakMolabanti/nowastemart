using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Supermarket.Application.OwnerTasks.Interfaces;
using Supermarket.Application.OwnerTasks.Models;

namespace Supermarket.Api.Controllers;

[ApiController]
[Route("api/owner-tasks")]
[Authorize(Roles = "Owner,Admin")]
public sealed class OwnerTasksController : ControllerBase
{
    private readonly IOwnerTaskService _tasks;

    public OwnerTasksController(IOwnerTaskService tasks) => _tasks = tasks;

    [HttpGet]
    public async Task<IActionResult> List(
        [FromQuery] Guid storeId,
        [FromQuery] bool includeCompleted = false,
        CancellationToken cancellationToken = default)
        => Ok(await _tasks.ListAsync(storeId, includeCompleted, cancellationToken));

    [HttpPost]
    public async Task<IActionResult> Create(
        [FromBody] CreateOwnerTaskRequest request,
        CancellationToken cancellationToken = default)
        => Ok(await _tasks.CreateAsync(request, cancellationToken));

    [HttpPatch("{taskId:guid}")]
    public async Task<IActionResult> Update(
        Guid taskId,
        [FromBody] UpdateOwnerTaskRequest request,
        CancellationToken cancellationToken = default)
        => Ok(await _tasks.UpdateAsync(taskId, request, cancellationToken));

    [HttpPost("{taskId:guid}/complete")]
    public async Task<IActionResult> SetCompleted(
        Guid taskId,
        [FromQuery] bool completed = true,
        CancellationToken cancellationToken = default)
        => Ok(await _tasks.SetCompletedAsync(taskId, completed, cancellationToken));

    [HttpDelete("{taskId:guid}")]
    public async Task<IActionResult> Delete(Guid taskId, CancellationToken cancellationToken = default)
    {
        await _tasks.DeleteAsync(taskId, cancellationToken);
        return NoContent();
    }

    [HttpPost("reorder")]
    public async Task<IActionResult> Reorder(
        [FromBody] ReorderOwnerTasksRequest request,
        CancellationToken cancellationToken = default)
    {
        await _tasks.ReorderAsync(request, cancellationToken);
        return NoContent();
    }
}
