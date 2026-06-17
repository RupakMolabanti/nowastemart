using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Supermarket.Domain.Entities;

namespace Supermarket.Infrastructure.Persistence.Configurations;

public sealed class InventoryItemConfiguration : IEntityTypeConfiguration<InventoryItem>
{
    public void Configure(EntityTypeBuilder<InventoryItem> builder)
    {
        builder.ToTable("Inventory");

        builder.HasKey(i => i.Id);

        builder.Property(i => i.LotNumber).HasMaxLength(64);
        builder.Property(i => i.UnitCostPrice).HasPrecision(18, 2);
        builder.Property(i => i.TaxType).HasConversion<string>().HasMaxLength(32);

        builder.HasIndex(i => i.ProductId);
        builder.HasIndex(i => i.ExpiryDate);
        builder.HasIndex(i => new { i.ProductId, i.ExpiryDate });
    }
}