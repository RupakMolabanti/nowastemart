using Supermarket.Domain.Common;

namespace Supermarket.Domain.Entities;

public sealed class CustomerDeviceToken : AuditableEntity
{
    public Guid CustomerId { get; set; }
    public User Customer { get; set; } = null!;

    public required string ExpoPushToken { get; set; }
    public string? Platform { get; set; }
    public DateTime LastSeenAtUtc { get; set; } = DateTime.UtcNow;
}
