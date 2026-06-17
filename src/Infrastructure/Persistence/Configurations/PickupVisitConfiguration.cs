using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Supermarket.Domain.Entities;

namespace Supermarket.Infrastructure.Persistence.Configurations;

public sealed class PickupVisitConfiguration : IEntityTypeConfiguration<PickupVisit>
{
    public void Configure(EntityTypeBuilder<PickupVisit> builder)
    {
        builder.ToTable("PickupVisits");

        builder.HasKey(x => x.Id);

        builder.HasIndex(x => new { x.StoreId, x.PlannedPickupAtUtc });
        builder.HasIndex(x => new { x.CustomerId, x.SubmittedAtUtc });

        builder.Property(x => x.PlannedPickupAtUtc).IsRequired();
        builder.Property(x => x.SubmittedAtUtc).IsRequired();
        builder.Property(x => x.Status).IsRequired();
        builder.Property(x => x.CustomerNotes).HasMaxLength(500);

        builder.HasOne(x => x.Customer)
            .WithMany()
            .HasForeignKey(x => x.CustomerId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(x => x.Store)
            .WithMany()
            .HasForeignKey(x => x.StoreId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasMany(x => x.Items)
            .WithOne(x => x.PickupVisit)
            .HasForeignKey(x => x.PickupVisitId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}

public sealed class PickupVisitItemConfiguration : IEntityTypeConfiguration<PickupVisitItem>
{
    public void Configure(EntityTypeBuilder<PickupVisitItem> builder)
    {
        builder.ToTable("PickupVisitItems");

        builder.HasKey(x => x.Id);

        builder.Property(x => x.ProductName).IsRequired().HasMaxLength(300);
        builder.Property(x => x.Quantity).IsRequired();
    }
}
