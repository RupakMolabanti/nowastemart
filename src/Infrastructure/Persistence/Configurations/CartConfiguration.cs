using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Supermarket.Domain.Entities;

namespace Supermarket.Infrastructure.Persistence.Configurations;

public sealed class CartConfiguration : IEntityTypeConfiguration<Cart>
{
    public void Configure(EntityTypeBuilder<Cart> builder)
    {
        builder.ToTable("Carts");

        builder.HasKey(x => x.Id);

        builder.HasIndex(x => new { x.CustomerId, x.StoreId });

        builder.Property(x => x.CustomerId).IsRequired();
        builder.Property(x => x.StoreId).IsRequired();

        builder.Property(x => x.IsActive).IsRequired();
    }
}
