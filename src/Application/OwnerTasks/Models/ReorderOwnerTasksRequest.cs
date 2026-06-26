namespace Supermarket.Application.OwnerTasks.Models;

public sealed record ReorderOwnerTasksRequest(
    Guid StoreId,
    IReadOnlyList<Guid> OrderedTaskIds);
