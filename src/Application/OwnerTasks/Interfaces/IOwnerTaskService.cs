using Supermarket.Application.OwnerTasks.Models;

namespace Supermarket.Application.OwnerTasks.Interfaces;

public interface IOwnerTaskService
{
    Task<IReadOnlyList<OwnerTaskDto>> ListAsync(
        Guid storeId,
        bool includeCompleted = false,
        CancellationToken cancellationToken = default);

    Task<OwnerTaskDto> CreateAsync(CreateOwnerTaskRequest request, CancellationToken cancellationToken = default);

    Task<OwnerTaskDto> UpdateAsync(Guid taskId, UpdateOwnerTaskRequest request, CancellationToken cancellationToken = default);

    Task<OwnerTaskDto> SetCompletedAsync(Guid taskId, bool isCompleted, CancellationToken cancellationToken = default);

    Task DeleteAsync(Guid taskId, CancellationToken cancellationToken = default);

    Task ReorderAsync(ReorderOwnerTasksRequest request, CancellationToken cancellationToken = default);
}
