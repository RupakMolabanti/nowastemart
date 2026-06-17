using Supermarket.Application.Profile.Models;

namespace Supermarket.Application.Profile.Interfaces;

public interface IOwnerProfileService
{
    Task<OwnerProfileDto> GetForCurrentUserAsync(CancellationToken cancellationToken = default);
    Task<OwnerProfileDto> UpdateForCurrentUserAsync(UpdateOwnerProfileRequest request, CancellationToken cancellationToken = default);
}
