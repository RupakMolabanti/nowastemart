using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Supermarket.Domain.Entities;
using Supermarket.Domain.Enums;

namespace Supermarket.Infrastructure.Persistence.Configurations;

public sealed class OrderConfiguration : IEntityTypeConfiguration<Order>
{
    public void Configure(EntityTypeBuilder<Order> builder)
    {
        builder.ToTable("Orders");

        builder.HasKey(x => x.Id);

        builder.Property(x => x.Status).IsRequired();
        builder.Property(x => x.FulfillmentType).IsRequired();
        builder.Property(x => x.PaymentMethod).IsRequired();
        builder.Property(x => x.PaymentStatus).IsRequired();
        builder.Property(x => x.SubtotalAmount).HasPrecision(18, 2);
        builder.Property(x => x.DiscountAmount).HasPrecision(18, 2);
        builder.Property(x => x.DeliveryFee).HasPrecision(18, 2);
        builder.Property(x => x.PlatformFeeAmount).HasPrecision(18, 2);
        builder.Property(x => x.ItemMarkupAmount).HasPrecision(18, 2);
        builder.Property(x => x.TotalAmount).HasPrecision(18, 2);
        builder.Property(x => x.WalletAmountApplied).HasPrecision(18, 2);
        builder.Property(x => x.AmountDue).HasPrecision(18, 2);
        builder.Property(x => x.CustomerNotes).HasMaxLength(2000);
        builder.Property(x => x.DeliveryAddressLine1).HasMaxLength(300);
        builder.Property(x => x.DeliveryAddressLine2).HasMaxLength(300);
        builder.Property(x => x.DeliveryCity).HasMaxLength(100);
        builder.Property(x => x.DeliveryPostalCode).HasMaxLength(20);
        builder.Property(x => x.DeliveryPhone).HasMaxLength(32);
        builder.Property(x => x.DeliveryPreferenceNote).HasMaxLength(500);
        builder.Property(x => x.UnavailableCreditAmount).HasPrecision(18, 2);
        builder.Property(x => x.ThirdPartyProvider).HasMaxLength(64);
        builder.Property(x => x.ThirdPartyQuoteId).HasMaxLength(128);
        builder.Property(x => x.ThirdPartyTrackingId).HasMaxLength(128);
        builder.Property(x => x.ThirdPartyTrackingUrl).HasMaxLength(500);
        builder.Property(x => x.ThirdPartySupportReference).HasMaxLength(64);
        builder.Property(x => x.StripeCheckoutSessionId).HasMaxLength(128);
        builder.Property(x => x.StripePaymentIntentId).HasMaxLength(128);
        builder.Property(x => x.DeliveryLatitude).HasPrecision(10, 7);
        builder.Property(x => x.DeliveryLongitude).HasPrecision(10, 7);

        builder.HasIndex(x => new { x.CustomerId, x.StoreId });
        builder.HasIndex(x => x.Status);
        builder.HasIndex(x => new { x.StoreId, x.FulfillmentType, x.Status });
    }
}
