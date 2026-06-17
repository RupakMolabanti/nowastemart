using MediatR;

namespace Supermarket.Application.Health.Queries.GetHealth;

public sealed class GetHealthQueryHandler : IRequestHandler<GetHealthQuery, HealthDto>
{
    public Task<HealthDto> Handle(GetHealthQuery request, CancellationToken cancellationToken) =>
        Task.FromResult(new HealthDto("Healthy", "Supermarket.Api", DateTime.UtcNow));
}