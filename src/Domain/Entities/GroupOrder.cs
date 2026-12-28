using Supermarket.Domain.Common;
using Supermarket.Domain.Enums;

namespace Supermarket.Domain.Entities;

/// <summary>One store cart inside a customer group. A group can have several open store orders.</summary>
public sealed class GroupOrder : AuditableEntity
{
    public Guid GroupId { get; set; }
    public CustomerGroup Group { get; set; } = null!;

    public Guid StoreId { get; set; }
    public Store Store { get; set; } = null!;

    public GroupOrderStatus Status { get; set; } = GroupOrderStatus.Open;

    /// <summary>Member the host chose as an extra payer. The host can always pay as well.</summary>
    public Guid? BackupPayerUserId { get; set; }

    public Guid? CheckoutUserId { get; set; }
    public Guid? CheckoutOrderId { get; set; }
    public Guid? PlacedOrderId { get; set; }

    /// <summary>Changes on every checkout claim so two payers cannot both win.</summary>
    public Guid ConcurrencyStamp { get; set; } = Guid.NewGuid();

    public ICollection<GroupOrderItem> Items { get; set; } = [];
}
