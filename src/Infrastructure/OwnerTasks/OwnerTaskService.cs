using Microsoft.EntityFrameworkCore;
using Supermarket.Application.Auth.Interfaces;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Application.OwnerTasks.Interfaces;
using Supermarket.Application.OwnerTasks.Models;
using Supermarket.Domain.Entities;

namespace Supermarket.Infrastructure.OwnerTasks;

public sealed class OwnerTaskService : IOwnerTaskService
{
    private readonly IApplicationDbContext _db;
    private readonly IStoreScopeService _storeScope;

    public OwnerTaskService(IApplicationDbContext db, IStoreScopeService storeScope)
    {
        _db = db;
        _storeScope = storeScope;
    }

    public async Task<IReadOnlyList<OwnerTaskDto>> ListAsync(
        Guid storeId,
        bool includeCompleted = false,
        CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);

        var query = _db.OwnerTasks.AsNoTracking()
            .Where(t => t.StoreId == storeId);

        if (!includeCompleted)
            query = query.Where(t => !t.IsCompleted);

        var tasks = await query
            .OrderBy(t => t.IsCompleted)
            .ThenBy(t => t.SortOrder)
            .ThenBy(t => t.DueDate)
            .ThenByDescending(t => t.CreatedAtUtc)
            .ToListAsync(cancellationToken);

        return tasks.Select(ToDto).ToList();
    }

    public async Task<OwnerTaskDto> CreateAsync(CreateOwnerTaskRequest request, CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(request.StoreId, cancellationToken);

        var title = request.Title?.Trim();
        if (string.IsNullOrWhiteSpace(title))
            throw new InvalidOperationException("Task title is required.");

        var maxSort = await _db.OwnerTasks
            .Where(t => t.StoreId == request.StoreId)
            .Select(t => (int?)t.SortOrder)
            .MaxAsync(cancellationToken) ?? -1;

        var task = new OwnerTask
        {
            StoreId = request.StoreId,
            Title = title,
            Notes = string.IsNullOrWhiteSpace(request.Notes) ? null : request.Notes.Trim(),
            DueDate = request.DueDate,
            IsCompleted = false,
            SortOrder = maxSort + 1
        };

        _db.OwnerTasks.Add(task);
        await _db.SaveChangesAsync(cancellationToken);

        return ToDto(task);
    }

    public async Task<OwnerTaskDto> UpdateAsync(Guid taskId, UpdateOwnerTaskRequest request, CancellationToken cancellationToken = default)
    {
        var task = await FindAccessibleTaskAsync(taskId, cancellationToken);

        if (request.Title is not null)
        {
            var title = request.Title.Trim();
            if (string.IsNullOrWhiteSpace(title))
                throw new InvalidOperationException("Task title cannot be empty.");
            task.Title = title;
        }

        if (request.Notes is not null)
            task.Notes = string.IsNullOrWhiteSpace(request.Notes) ? null : request.Notes.Trim();

        if (request.DueDate.HasValue)
            task.DueDate = request.DueDate;

        if (request.IsCompleted.HasValue)
            ApplyCompletion(task, request.IsCompleted.Value);

        await _db.SaveChangesAsync(cancellationToken);
        return ToDto(task);
    }

    public async Task<OwnerTaskDto> SetCompletedAsync(Guid taskId, bool isCompleted, CancellationToken cancellationToken = default)
    {
        var task = await FindAccessibleTaskAsync(taskId, cancellationToken);
        ApplyCompletion(task, isCompleted);
        await _db.SaveChangesAsync(cancellationToken);
        return ToDto(task);
    }

    public async Task DeleteAsync(Guid taskId, CancellationToken cancellationToken = default)
    {
        var task = await FindAccessibleTaskAsync(taskId, cancellationToken);
        _db.OwnerTasks.Remove(task);
        await _db.SaveChangesAsync(cancellationToken);
    }

    public async Task ReorderAsync(ReorderOwnerTasksRequest request, CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(request.StoreId, cancellationToken);

        if (request.OrderedTaskIds.Count == 0)
            return;

        var tasks = await _db.OwnerTasks
            .Where(t => t.StoreId == request.StoreId && request.OrderedTaskIds.Contains(t.Id))
            .ToListAsync(cancellationToken);

        if (tasks.Count != request.OrderedTaskIds.Count)
            throw new InvalidOperationException("One or more tasks were not found for this store.");

        var orderLookup = request.OrderedTaskIds
            .Select((id, index) => (id, index))
            .ToDictionary(x => x.id, x => x.index);

        foreach (var task in tasks)
            task.SortOrder = orderLookup[task.Id];

        await _db.SaveChangesAsync(cancellationToken);
    }

    private async Task<OwnerTask> FindAccessibleTaskAsync(Guid taskId, CancellationToken cancellationToken)
    {
        var task = await _db.OwnerTasks
            .Include(t => t.Store)
            .FirstOrDefaultAsync(t => t.Id == taskId, cancellationToken)
            ?? throw new InvalidOperationException("Task not found.");

        await _storeScope.EnsureCanAccessStoreAsync(task.StoreId, cancellationToken);
        return task;
    }

    private static void ApplyCompletion(OwnerTask task, bool isCompleted)
    {
        task.IsCompleted = isCompleted;
        task.CompletedAtUtc = isCompleted ? DateTime.UtcNow : null;
    }

    private static OwnerTaskDto ToDto(OwnerTask task) =>
        new(
            task.Id,
            task.StoreId,
            task.Title,
            task.Notes,
            task.DueDate,
            task.IsCompleted,
            task.CompletedAtUtc,
            task.CreatedAtUtc,
            task.SortOrder);
}
