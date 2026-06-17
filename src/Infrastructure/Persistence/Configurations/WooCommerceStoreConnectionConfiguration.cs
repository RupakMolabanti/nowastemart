using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Supermarket.Domain.Entities;

namespace Supermarket.Infrastructure.Persistence.Configurations;

public sealed class WooCommerceStoreConnectionConfiguration : IEntityTypeConfiguration<WooCommerceStoreConnection>
{
    public void Configure(EntityTypeBuilder<WooCommerceStoreConnection> builder)
    {
        builder.ToTable("WooCommerceStoreConnections");

        builder.HasKey(c => c.Id);

        builder.Property(c => c.SiteUrl).HasMaxLength(500).IsRequired();
        builder.Property(c => c.ConsumerKey).HasMaxLength(256).IsRequired();
        builder.Property(c => c.ConsumerSecret).HasMaxLength(256).IsRequired();
        builder.Property(c => c.ExpiryMetaKey).HasMaxLength(64).IsRequired();
        builder.Property(c => c.LastSyncError).HasMaxLength(2000);
        builder.Property(c => c.LastOrderSyncError).HasMaxLength(2000);

        builder.HasIndex(c => c.StoreId).IsUnique();

        builder.HasOne(c => c.Store)
            .WithOne(s => s.WooCommerceConnection)
            .HasForeignKey<WooCommerceStoreConnection>(c => c.StoreId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
