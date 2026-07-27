using Supermarket.Domain.Common;

namespace Supermarket.Domain.Entities;

/// <summary>Lead from the public marketing site - store owners requesting to join.</summary>
public sealed class OwnerJoinLead : AuditableEntity
{
    public required string FullName { get; set; }
    public required string Email { get; set; }
    public required string Phone { get; set; }
    public required string ShopName { get; set; }
    public required string Location { get; set; }
    public string? State { get; set; }
    public string? Postcode { get; set; }
    public string? Abn { get; set; }
    public string? Message { get; set; }
    public string? Source { get; set; }
    public bool NotifiedByEmail { get; set; }
}