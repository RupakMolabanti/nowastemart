using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Supermarket.Domain.Entities;

namespace Supermarket.Infrastructure.Persistence.Configurations;

public sealed class StoreBannerConfiguration : IEntityTypeConfiguration<StoreBanner>
{
    public void Configure(EntityTypeBuilder<StoreBanner> builder)
    {
        builder.ToTable("StoreBanners");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.ImageUrl).IsRequired().HasMaxLength(1000);
        builder.Property(x => x.Title).HasMaxLength(200);
        builder.HasIndex(x => new { x.StoreId, x.IsActive, x.SortOrder });
        builder.HasOne(x => x.Store)
            .WithMany()
            .HasForeignKey(x => x.StoreId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}