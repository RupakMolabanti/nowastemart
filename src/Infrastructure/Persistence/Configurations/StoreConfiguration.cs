using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Supermarket.Domain.Entities;

namespace Supermarket.Infrastructure.Persistence.Configurations;

public sealed class StoreConfiguration : IEntityTypeConfiguration<Store>
{
    public void Configure(EntityTypeBuilder<Store> builder)
    {
        builder.ToTable("Stores");

        builder.HasKey(s => s.Id);

        builder.Property(s => s.Name).HasMaxLength(200).IsRequired();
        builder.Property(s => s.Description).HasMaxLength(2000);
        builder.Property(s => s.AddressLine1).HasMaxLength(300);
        builder.Property(s => s.City).HasMaxLength(100);
        builder.Property(s => s.PostalCode).HasMaxLength(20);
        builder.Property(s => s.PhoneNumber).HasMaxLength(32);
        builder.Property(s => s.ExternalStoreCode).HasMaxLength(64);
        builder.Property(s => s.WooCommerceSiteUrl).HasMaxLength(500);
        builder.Property(s => s.LogoUrl).HasMaxLength(500);
        builder.Property(s => s.OpeningHoursJson).HasMaxLength(2000);
        builder.Property(s => s.TimeZoneId).HasMaxLength(100);
        builder.Property(s => s.Latitude).HasPrecision(10, 7);
        builder.HasIndex(s => s.ExternalStoreCode);
        builder.Property(s => s.Longitude).HasPrecision(10, 7);

        builder.HasIndex(s => s.OwnerId);
        builder.HasIndex(s => new { s.City, s.IsActive });

        builder.Property(s => s.StoreDeliveryFee).HasPrecision(18, 2);
        builder.Property(s => s.StoreDeliveryMinOrder).HasPrecision(18, 2);
        builder.Property(s => s.DeliveryFeeTiersJson).HasMaxLength(4000);
        builder.Property(s => s.StoreDeliveryDescription).HasMaxLength(2000);
        builder.Property(s => s.DeliveryByLocalTime).HasColumnType("time");
        builder.Property(s => s.DeliveryRadiusKm).HasPrecision(8, 2);
        builder.Property(s => s.StripeConnectAccountId).HasMaxLength(128);
        builder.HasIndex(s => s.StripeConnectAccountId);

        builder.HasMany(s => s.Products)
            .WithOne(p => p.Store)
            .HasForeignKey(p => p.StoreId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}