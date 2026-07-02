using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Supermarket.Domain.Entities;

namespace Supermarket.Infrastructure.Persistence.Configurations;

public sealed class PosterBackgroundCacheConfiguration : IEntityTypeConfiguration<PosterBackgroundCache>
{
    public void Configure(EntityTypeBuilder<PosterBackgroundCache> builder)
    {
        builder.ToTable("PosterBackgroundCaches");
        builder.HasKey(x => x.Id);

        builder.Property(x => x.CacheKey).HasMaxLength(128);
        builder.Property(x => x.OfferType).HasMaxLength(32);
        builder.Property(x => x.PrimaryColor).HasMaxLength(16);
        builder.Property(x => x.SecondaryColor).HasMaxLength(16);
        builder.Property(x => x.BackgroundUrl).HasMaxLength(2048);
        builder.Property(x => x.PromptUsed).HasMaxLength(4000);

        builder.HasIndex(x => x.CacheKey).IsUnique();
        builder.HasIndex(x => x.ExpiresAtUtc);
    }
}
