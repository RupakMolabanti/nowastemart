using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Supermarket.Domain.Entities;

namespace Supermarket.Infrastructure.Persistence.Configurations;

public sealed class OrderReturnRequestConfiguration : IEntityTypeConfiguration<OrderReturnRequest>
{
    public void Configure(EntityTypeBuilder<OrderReturnRequest> builder)
    {
        builder.ToTable("OrderReturnRequests");

        builder.HasKey(x => x.Id);

        builder.Property(x => x.Reason).IsRequired().HasMaxLength(1000);
        builder.Property(x => x.ImageUrl).IsRequired().HasMaxLength(2000);
        builder.Property(x => x.Status).IsRequired();
        builder.Property(x => x.ReviewerNotes).HasMaxLength(1000);

        builder.HasIndex(x => new { x.StoreId, x.Status });
        builder.HasIndex(x => x.OrderId);

        builder.HasOne(x => x.Order)
            .WithMany()
            .HasForeignKey(x => x.OrderId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(x => x.Store)
            .WithMany()
            .HasForeignKey(x => x.StoreId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(x => x.Customer)
            .WithMany()
            .HasForeignKey(x => x.CustomerId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
