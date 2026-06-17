namespace Supermarket.Application.OwnerTasks.Models;

public sealed class UpdateOwnerTaskRequest
{
    public string? Title { get; set; }
    public string? Notes { get; set; }
    public DateOnly? DueDate { get; set; }
    public bool? IsCompleted { get; set; }
}
