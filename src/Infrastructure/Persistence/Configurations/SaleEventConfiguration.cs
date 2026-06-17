using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Supermarket.Domain.Entities;

namespace Supermarket.Infrastructure.Persistence.Configurations;

public sealed class SaleEventConfiguration : IEntityTypeConfiguration<SaleEvent>
{
    public void Configure(EntityTypeBuilder<SaleEvent> builder)
    {
        builder.ToTable("SaleEvents");
        builder.HasKey(x => x.Id);

        builder.Property(x => x.Source).HasMaxLength(32);
        builder.Property(x => x.ExternalRef).HasMaxLength(128);
        builder.Property(x => x.Sku).HasMaxLength(64);
        builder.Property(x => x.ProductName).HasMaxLength(300);
        builder.Property(x => x.CategoryName).HasMaxLength(120);
        builder.Property(x => x.UnitPrice).HasPrecision(18, 2);

        builder.HasIndex(x => new { x.StoreId, x.ExternalRef })
            .IsUnique()
            .HasFilter("\"ExternalRef\" IS NOT NULL");

        builder.HasIndex(x => x.StoreId);
        builder.HasIndex(x => x.ProductId);
        builder.HasIndex(x => x.SoldAtUtc);

        builder.HasOne(x => x.Store).WithMany().HasForeignKey(x => x.StoreId).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne(x => x.Product).WithMany().HasForeignKey(x => x.ProductId).IsRequired(false).OnDelete(DeleteBehavior.SetNull);
    }
}