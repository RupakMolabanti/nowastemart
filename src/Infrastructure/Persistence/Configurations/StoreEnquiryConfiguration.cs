using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Supermarket.Domain.Entities;

namespace Supermarket.Infrastructure.Persistence.Configurations;

public sealed class StoreEnquiryConfiguration : IEntityTypeConfiguration<StoreEnquiry>
{
    public void Configure(EntityTypeBuilder<StoreEnquiry> builder)
    {
        builder.ToTable("StoreEnquiries");
        builder.HasKey(x => x.Id);

        builder.Property(x => x.Subject).HasMaxLength(160).IsRequired();
        builder.Property(x => x.Message).HasMaxLength(2000).IsRequired();
        builder.Property(x => x.OwnerReply).HasMaxLength(2000);

        builder.HasIndex(x => x.CustomerId);
        builder.HasIndex(x => new { x.StoreId, x.Status });
        builder.HasIndex(x => x.CreatedAtUtc);

        builder.HasOne(x => x.Customer)
            .WithMany()
            .HasForeignKey(x => x.CustomerId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(x => x.Store)
            .WithMany()
            .HasForeignKey(x => x.StoreId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
