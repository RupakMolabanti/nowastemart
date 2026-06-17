using Supermarket.Domain.Common;

namespace Supermarket.Domain.Entities;

public sealed class Store : AuditableEntity
{
    public Guid OwnerId { get; set; }
    public required string Name { get; set; }
    public string? Description { get; set; }
    public string? AddressLine1 { get; set; }
    public string? City { get; set; }
    public string? PostalCode { get; set; }
    public string? LogoUrl { get; set; }
    public string? PhoneNumber { get; set; }
    public double? Latitude { get; set; }
    public double? Longitude { get; set; }
    public bool IsActive { get; set; } = true;
    public string? ExternalStoreCode { get; set; }
    public string? WooCommerceSiteUrl { get; set; }

    public User Owner { get; set; } = null!;
    public WooCommerceStoreConnection? WooCommerceConnection { get; set; }
    public ICollection<Product> Products { get; set; } = [];
}