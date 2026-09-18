using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Supermarket.Domain.Entities;

namespace Supermarket.Infrastructure.Persistence.Configurations;

public sealed class StockReceiptConfiguration : IEntityTypeConfiguration<StockReceipt>
{
    public void Configure(EntityTypeBuilder<StockReceipt> builder)
    {
        builder.ToTable("StockReceipts");

        builder.HasKey(r => r.Id);

        builder.Property(r => r.SupplierName).HasMaxLength(200);
        builder.Property(r => r.InvoiceNumber).HasMaxLength(100);
        builder.Property(r => r.UnitCostPrice).HasPrecision(18, 2);

        builder.HasIndex(r => new { r.StoreId, r.ProductId, r.ReceivedAtUtc });
        builder.HasIndex(r => new { r.StoreId, r.SupplierName });

        builder.HasOne(r => r.Store)
            .WithMany()
            .HasForeignKey(r => r.StoreId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(r => r.Product)
            .WithMany()
            .HasForeignKey(r => r.ProductId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(r => r.InventoryItem)
            .WithMany()
            .HasForeignKey(r => r.InventoryItemId)
            .OnDelete(DeleteBehavior.SetNull)
            .IsRequired(false);
    }
}
