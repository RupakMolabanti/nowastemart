using Supermarket.Domain.Common;
using Supermarket.Domain.Enums;

namespace Supermarket.Domain.Entities;

public sealed class RegistrationInvite : AuditableEntity
{
    public required string Email { get; set; }
    public UserRole Role { get; set; }
    public required string TokenHash { get; set; }
    public DateTime ExpiresAtUtc { get; set; }
    public DateTime? UsedAtUtc { get; set; }
}
