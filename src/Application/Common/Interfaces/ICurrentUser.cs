using Supermarket.Domain.Enums;

namespace Supermarket.Application.Common.Interfaces;

public interface ICurrentUser
{
    Guid UserId { get; }
    UserRole Role { get; }
}
