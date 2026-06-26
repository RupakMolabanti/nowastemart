namespace Supermarket.Application.OwnerTasks.Models;

public sealed record OwnerTaskDto(
    Guid Id,
    Guid StoreId,
    string Title,
    string? Notes,
    DateOnly? DueDate,
    bool IsCompleted,
    DateTime? CompletedAtUtc,
    DateTime CreatedAtUtc,
    int SortOrder);
