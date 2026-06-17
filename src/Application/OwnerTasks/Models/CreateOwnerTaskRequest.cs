namespace Supermarket.Application.OwnerTasks.Models;

public sealed class CreateOwnerTaskRequest
{
    public Guid StoreId { get; set; }
    public required string Title { get; set; }
    public string? Notes { get; set; }
    public DateOnly? DueDate { get; set; }
}
