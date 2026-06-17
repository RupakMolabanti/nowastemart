using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Supermarket.Domain.Entities;

namespace Supermarket.Infrastructure.Persistence.Configurations;

public sealed class OwnerTaskConfiguration : IEntityTypeConfiguration<OwnerTask>
{
    public void Configure(EntityTypeBuilder<OwnerTask> builder)
    {
        builder.ToTable("OwnerTasks");

        builder.HasKey(t => t.Id);

        builder.Property(t => t.Title).HasMaxLength(200).IsRequired();
        builder.Property(t => t.Notes).HasMaxLength(2000);

        builder.HasIndex(t => new { t.StoreId, t.IsCompleted, t.CreatedAtUtc });

        builder.HasOne(t => t.Store)
            .WithMany()
            .HasForeignKey(t => t.StoreId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
