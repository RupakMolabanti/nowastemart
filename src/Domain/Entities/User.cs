using Supermarket.Domain.Common;
using Supermarket.Domain.Enums;

namespace Supermarket.Domain.Entities;

public sealed class User : AuditableEntity
{
    public required string Email { get; set; }
    public required string PasswordHash { get; set; }
    public required string FullName { get; set; }
    public string? PhoneNumber { get; set; }
    public UserRole Role { get; set; }
    public bool IsActive { get; set; } = true;

    /// <summary>When true, restock can be saved directly to the catalog DB; otherwise export-only for Idealpos.</summary>
    public bool RestockSaveToDatabaseEnabled { get; set; }

    public ICollection<Store> Stores { get; set; } = [];
    public ICollection<Notification> Notifications { get; set; } = [];
    public ICollection<RefreshToken> RefreshTokens { get; set; } = [];
}