using MediatR;

namespace Supermarket.Application.Health.Queries.GetHealth;

public sealed record GetHealthQuery : IRequest<HealthDto>;

public sealed record HealthDto(string Status, string Service, DateTime UtcNow);