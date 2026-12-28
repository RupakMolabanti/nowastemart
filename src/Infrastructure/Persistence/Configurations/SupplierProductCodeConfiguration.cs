using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Supermarket.Domain.Entities;

namespace Supermarket.Infrastructure.Persistence.Configurations;

public sealed class SupplierProductCodeConfiguration : IEntityTypeConfiguration<SupplierProductCode>
{
    public void Configure(EntityTypeBuilder<SupplierProductCode> builder)
    {
        builder.ToTable("SupplierProductCodes");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.SupplierName).HasMaxLength(200).IsRequired();
        builder.Property(x => x.SupplierCode).HasMaxLength(64).IsRequired();
        builder.HasIndex(x => new { x.StoreId, x.SupplierName, x.SupplierCode }).IsUnique();
        builder.HasOne(x => x.Store).WithMany().HasForeignKey(x => x.StoreId).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne(x => x.Product).WithMany().HasForeignKey(x => x.ProductId).OnDelete(DeleteBehavior.Cascade);
    }
}
