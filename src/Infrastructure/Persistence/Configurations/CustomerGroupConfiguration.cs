using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Supermarket.Domain.Entities;

namespace Supermarket.Infrastructure.Persistence.Configurations;

public sealed class CustomerGroupConfiguration : IEntityTypeConfiguration<CustomerGroup>
{
    public void Configure(EntityTypeBuilder<CustomerGroup> builder)
    {
        builder.ToTable("CustomerGroups");
        builder.HasKey(g => g.Id);
        builder.Property(g => g.Name).HasMaxLength(60).IsRequired();
        builder.Property(g => g.InviteToken).HasMaxLength(64).IsRequired();
        builder.HasIndex(g => g.InviteToken).IsUnique();
        builder.HasIndex(g => g.HostUserId);
        builder.HasOne(g => g.Host).WithMany().HasForeignKey(g => g.HostUserId).OnDelete(DeleteBehavior.Restrict);
        builder.HasMany(g => g.Members).WithOne(m => m.Group).HasForeignKey(m => m.GroupId).OnDelete(DeleteBehavior.Cascade);
        builder.HasMany(g => g.Orders).WithOne(o => o.Group).HasForeignKey(o => o.GroupId).OnDelete(DeleteBehavior.Cascade);
    }
}

public sealed class CustomerGroupMemberConfiguration : IEntityTypeConfiguration<CustomerGroupMember>
{
    public void Configure(EntityTypeBuilder<CustomerGroupMember> builder)
    {
        builder.ToTable("CustomerGroupMembers");
        builder.HasKey(m => m.Id);
        builder.HasIndex(m => new { m.GroupId, m.UserId }).IsUnique();
        builder.HasOne(m => m.User).WithMany().HasForeignKey(m => m.UserId).OnDelete(DeleteBehavior.Cascade);
    }
}

public sealed class GroupOrderConfiguration : IEntityTypeConfiguration<GroupOrder>
{
    public void Configure(EntityTypeBuilder<GroupOrder> builder)
    {
        builder.ToTable("GroupOrders");
        builder.HasKey(o => o.Id);
        builder.Property(o => o.Status).HasConversion<string>().HasMaxLength(24);
        builder.Property(o => o.ConcurrencyStamp).IsConcurrencyToken();
        builder.HasIndex(o => new { o.GroupId, o.StoreId, o.Status });
        builder.HasOne(o => o.Store).WithMany().HasForeignKey(o => o.StoreId).OnDelete(DeleteBehavior.Restrict);
        builder.HasMany(o => o.Items).WithOne(i => i.GroupOrder).HasForeignKey(i => i.GroupOrderId).OnDelete(DeleteBehavior.Cascade);
    }
}

public sealed class GroupOrderItemConfiguration : IEntityTypeConfiguration<GroupOrderItem>
{
    public void Configure(EntityTypeBuilder<GroupOrderItem> builder)
    {
        builder.ToTable("GroupOrderItems");
        builder.HasKey(i => i.Id);
        builder.HasIndex(i => new { i.GroupOrderId, i.ProductId, i.AddedByUserId }).IsUnique();
        builder.HasOne(i => i.Product).WithMany().HasForeignKey(i => i.ProductId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne(i => i.AddedBy).WithMany().HasForeignKey(i => i.AddedByUserId).OnDelete(DeleteBehavior.Restrict);
    }
}
