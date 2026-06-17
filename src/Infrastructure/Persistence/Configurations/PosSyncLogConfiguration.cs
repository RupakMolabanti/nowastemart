using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Supermarket.Domain.Entities;

namespace Supermarket.Infrastructure.Persistence.Configurations;

public sealed class PosSyncLogConfiguration : IEntityTypeConfiguration<PosSyncLog>
{
    public void Configure(EntityTypeBuilder<PosSyncLog> builder)
    {
        builder.ToTable("PosSyncLogs");
        builder.HasKey(x => x.Id);

        builder.Property(x => x.Source).HasMaxLength(32);
        builder.Property(x => x.Status).HasMaxLength(32);
        builder.Property(x => x.Notes).HasMaxLength(2000);

        builder.HasIndex(x => x.StoreId);
        builder.HasIndex(x => x.CreatedAtUtc);

        builder.HasOne(x => x.Store).WithMany().HasForeignKey(x => x.StoreId).OnDelete(DeleteBehavior.Cascade);
    }
}