using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Supermarket.Domain.Entities;

namespace Supermarket.Infrastructure.Persistence.Configurations;

public sealed class StoreSupplierConfiguration : IEntityTypeConfiguration<StoreSupplier>
{
    public void Configure(EntityTypeBuilder<StoreSupplier> builder)
    {
        builder.ToTable("StoreSuppliers");

        builder.HasKey(s => s.Id);

        builder.Property(s => s.Name).HasMaxLength(200).IsRequired();
        builder.Property(s => s.InvoiceReadPrompt).HasMaxLength(8000);

        builder.HasIndex(s => new { s.StoreId, s.Name }).IsUnique();
        builder.HasIndex(s => new { s.StoreId, s.IsActive });

        builder.HasOne(s => s.Store)
            .WithMany()
            .HasForeignKey(s => s.StoreId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
