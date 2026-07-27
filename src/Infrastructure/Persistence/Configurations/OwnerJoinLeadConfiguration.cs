using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Supermarket.Domain.Entities;

namespace Supermarket.Infrastructure.Persistence.Configurations;

public sealed class OwnerJoinLeadConfiguration : IEntityTypeConfiguration<OwnerJoinLead>
{
    public void Configure(EntityTypeBuilder<OwnerJoinLead> builder)
    {
        builder.ToTable("OwnerJoinLeads");
        builder.HasKey(x => x.Id);

        builder.Property(x => x.FullName).HasMaxLength(120).IsRequired();
        builder.Property(x => x.Email).HasMaxLength(200).IsRequired();
        builder.Property(x => x.Phone).HasMaxLength(40).IsRequired();
        builder.Property(x => x.ShopName).HasMaxLength(160).IsRequired();
        builder.Property(x => x.Location).HasMaxLength(200).IsRequired();
        builder.Property(x => x.State).HasMaxLength(40);
        builder.Property(x => x.Postcode).HasMaxLength(12);
        builder.Property(x => x.Abn).HasMaxLength(20);
        builder.Property(x => x.Message).HasMaxLength(2000);
        builder.Property(x => x.Source).HasMaxLength(80);

        builder.HasIndex(x => x.Email);
        builder.HasIndex(x => x.CreatedAtUtc);
    }
}