using Supermarket.Domain.Common;

namespace Supermarket.Domain.Entities;

public sealed class PosApiCredential : AuditableEntity
{
    public Guid StoreId { get; set; }
    public Store Store { get; set; } = null!;

    public required string Name { get; set; }

    public required string ApiKeyHash { get; set; }
    public required string ApiSecretHash { get; set; }

    public bool CanRead { get; set; } = true;
    public bool CanWrite { get; set; } = true;

    public bool IsActive { get; set; } = true;
    public DateTime? LastUsedAtUtc { get; set; }
}
