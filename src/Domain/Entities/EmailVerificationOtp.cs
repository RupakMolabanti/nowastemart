using Supermarket.Domain.Common;

namespace Supermarket.Domain.Entities;

public sealed class EmailVerificationOtp : AuditableEntity
{
    public required string Email { get; set; }
    public required string Purpose { get; set; }
    public required string CodeHash { get; set; }
    public DateTime ExpiresAtUtc { get; set; }
    public DateTime? UsedAtUtc { get; set; }
    public int AttemptCount { get; set; }
}
