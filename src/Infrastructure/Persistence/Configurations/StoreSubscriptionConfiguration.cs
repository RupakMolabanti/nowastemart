using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Supermarket.Domain.Entities;

namespace Supermarket.Infrastructure.Persistence.Configurations;

public sealed class StoreSubscriptionConfiguration : IEntityTypeConfiguration<StoreSubscription>
{
    public void Configure(EntityTypeBuilder<StoreSubscription> builder)
    {
        builder.ToTable("StoreSubscriptions");
        builder.HasKey(x => x.Id);

        builder.Property(x => x.Status).HasConversion<string>().HasMaxLength(32);
        builder.Property(x => x.StripeCustomerId).HasMaxLength(128);
        builder.Property(x => x.StripeSubscriptionId).HasMaxLength(128);
        builder.Property(x => x.StripePriceId).HasMaxLength(128);

        builder.HasIndex(x => x.StoreId).IsUnique();
        builder.HasIndex(x => x.StripeSubscriptionId);
        builder.HasIndex(x => x.StripeCustomerId);

        builder.HasOne(x => x.Store)
            .WithOne()
            .HasForeignKey<StoreSubscription>(x => x.StoreId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}