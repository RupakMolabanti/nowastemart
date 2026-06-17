using Supermarket.Domain.Enums;

namespace Supermarket.Application.Customer.Models;

public sealed record PickupVisitItemDto(
    Guid ProductId,
    string ProductName,
    int Quantity);

public sealed record PickupVisitDto(
    Guid VisitId,
    Guid StoreId,
    string StoreName,
    DateTime PlannedPickupAtUtc,
    PickupVisitStatus Status,
    DateTime SubmittedAtUtc,
    IReadOnlyList<PickupVisitItemDto> Items,
    string? CustomerFullName = null,
    string? CustomerEmail = null,
    string? CustomerPhone = null);
