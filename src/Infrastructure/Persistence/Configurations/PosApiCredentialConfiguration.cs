using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Supermarket.Domain.Entities;

namespace Supermarket.Infrastructure.Persistence.Configurations;

public sealed class PosApiCredentialConfiguration : IEntityTypeConfiguration<PosApiCredential>
{
    public void Configure(EntityTypeBuilder<PosApiCredential> builder)
    {
        builder.ToTable("PosApiCredentials");

        builder.HasKey(x => x.Id);

        builder.Property(x => x.Name).HasMaxLength(128).IsRequired();
        builder.Property(x => x.ApiKeyHash).HasMaxLength(128).IsRequired();
        builder.Property(x => x.ApiSecretHash).HasMaxLength(128).IsRequired();

        builder.HasIndex(x => x.StoreId);
        builder.HasIndex(x => x.ApiKeyHash).IsUnique();
        builder.HasIndex(x => x.IsActive);
    }
}
