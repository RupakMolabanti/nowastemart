using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Supermarket.Domain.Entities;

namespace Supermarket.Infrastructure.Persistence.Configurations;

public sealed class ProductConfiguration : IEntityTypeConfiguration<Product>
{
    public void Configure(EntityTypeBuilder<Product> builder)
    {
        builder.ToTable("Products");

        builder.HasKey(p => p.Id);

        builder.Property(p => p.Name).HasMaxLength(200).IsRequired();
        builder.Property(p => p.DisplayName).HasMaxLength(300);
        builder.Property(p => p.Description).HasMaxLength(4000);
        builder.Property(p => p.Category).HasMaxLength(100).IsRequired();
        builder.Property(p => p.Sku).HasMaxLength(64);
        builder.Property(p => p.StockCode).HasMaxLength(32);
        builder.Property(p => p.Barcode).HasMaxLength(32);
        builder.Property(p => p.UnitPrice).HasPrecision(18, 2);
        builder.Property(p => p.ImageUrl).HasMaxLength(2048);

        builder.HasIndex(p => p.StoreId);
        builder.HasIndex(p => p.Category);
        builder.HasIndex(p => new { p.StoreId, p.IsActive });
        builder.HasIndex(p => new { p.StoreId, p.Sku }).IsUnique().HasFilter("\"Sku\" IS NOT NULL AND \"Sku\" <> ''");
        builder.HasIndex(p => new { p.StoreId, p.StockCode }).IsUnique().HasFilter("\"StockCode\" IS NOT NULL AND \"StockCode\" <> ''");
        builder.HasIndex(p => new { p.StoreId, p.Barcode }).HasFilter("\"Barcode\" IS NOT NULL AND \"Barcode\" <> ''");

        builder.Property(p => p.SearchVector).HasColumnType("tsvector");

        builder.HasGeneratedTsVectorColumn(
            p => p.SearchVector,
            "english",
            p => new { p.Name, p.Description });

        builder.HasIndex(p => p.SearchVector).HasMethod("GIN");

        builder.HasMany(p => p.InventoryItems)
            .WithOne(i => i.Product)
            .HasForeignKey(i => i.ProductId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}