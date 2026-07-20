using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Supermarket.Domain.Entities;

namespace Supermarket.Infrastructure.Persistence.Configurations;

public sealed class CustomerDeviceTokenConfiguration : IEntityTypeConfiguration<CustomerDeviceToken>
{
    public void Configure(EntityTypeBuilder<CustomerDeviceToken> builder)
    {
        builder.ToTable("CustomerDeviceTokens");
        builder.HasKey(x => x.Id);

        builder.Property(x => x.ExpoPushToken).HasMaxLength(200).IsRequired();
        builder.Property(x => x.Platform).HasMaxLength(40);

        builder.HasIndex(x => x.CustomerId);
        builder.HasIndex(x => x.ExpoPushToken).IsUnique();

        builder.HasOne(x => x.Customer)
            .WithMany()
            .HasForeignKey(x => x.CustomerId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
