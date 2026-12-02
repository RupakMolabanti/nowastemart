using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Supermarket.Domain.Entities;

namespace Supermarket.Infrastructure.Persistence.Configurations;

public sealed class ImperfectSaleWatchConfiguration : IEntityTypeConfiguration<ImperfectSaleWatch>
{
    public void Configure(EntityTypeBuilder<ImperfectSaleWatch> builder)
    {
        builder.ToTable("ImperfectSaleWatches");
        builder.HasKey(x => x.Id);

        builder.HasIndex(x => x.CustomerId).IsUnique();

        builder.HasOne(x => x.Customer)
            .WithMany()
            .HasForeignKey(x => x.CustomerId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
