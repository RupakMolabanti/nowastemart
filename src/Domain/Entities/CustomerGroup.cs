using Supermarket.Domain.Common;

namespace Supermarket.Domain.Entities;

public sealed class CustomerGroup : AuditableEntity
{
    public Guid HostUserId { get; set; }
    public User Host { get; set; } = null!;

    public required string Name { get; set; }

    /// <summary>Unguessable token used in the invite link.</summary>
    public required string InviteToken { get; set; }

    public bool InviteEnabled { get; set; } = true;
    public bool IsClosed { get; set; }

    public ICollection<CustomerGroupMember> Members { get; set; } = [];
    public ICollection<GroupOrder> Orders { get; set; } = [];
}
