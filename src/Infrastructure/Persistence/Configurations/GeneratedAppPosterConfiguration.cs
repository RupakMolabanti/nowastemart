using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Supermarket.Domain.Entities;

namespace Supermarket.Infrastructure.Persistence.Configurations;

public sealed class GeneratedAppPosterConfiguration : IEntityTypeConfiguration<GeneratedAppPoster>
{
    public void Configure(EntityTypeBuilder<GeneratedAppPoster> builder)
    {
        builder.ToTable("GeneratedAppPosters");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.ImageUrl).IsRequired().HasMaxLength(1000);
        builder.Property(x => x.ProductName).HasMaxLength(200);
        builder.HasIndex(x => new { x.StoreId, x.CreatedAtUtc });
        builder.HasOne(x => x.Store)
            .WithMany()
            .HasForeignKey(x => x.StoreId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}

public sealed class StoreBannerArchiveConfiguration : IEntityTypeConfiguration<StoreBannerArchive>
{
    public void Configure(EntityTypeBuilder<StoreBannerArchive> builder)
    {
        builder.ToTable("StoreBannerArchives");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.ImageUrl).IsRequired().HasMaxLength(1000);
        builder.Property(x => x.Title).HasMaxLength(200);
        builder.Property(x => x.ProductIdsJson).HasMaxLength(4000);
        builder.HasIndex(x => x.BannerId).IsUnique();
        builder.HasIndex(x => x.StoreId);
    }
}
