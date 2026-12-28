using Supermarket.Domain.Common;

namespace Supermarket.Domain.Entities;

public sealed class CustomerGroupMember : AuditableEntity
{
    public Guid GroupId { get; set; }
    public CustomerGroup Group { get; set; } = null!;

    public Guid UserId { get; set; }
    public User User { get; set; } = null!;
}
