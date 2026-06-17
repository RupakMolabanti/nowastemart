namespace Supermarket.Application.Customer.Models;

public sealed record SchedulePickupRequest(
    Guid StoreId,
    DateTime PlannedPickupAtUtc,
    string? Notes = null);
