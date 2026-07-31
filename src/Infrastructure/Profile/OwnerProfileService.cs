using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using Supermarket.Application.Auth.Interfaces;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Application.Profile.Interfaces;
using Supermarket.Application.Profile.Models;
using Supermarket.Domain.Enums;

namespace Supermarket.Infrastructure.Profile;

public sealed class OwnerProfileService : IOwnerProfileService
{
    private static readonly Regex HexColorRegex = new(
        @"^#[0-9A-Fa-f]{6}$",
        RegexOptions.Compiled | RegexOptions.CultureInvariant);

    private readonly IApplicationDbContext _db;
    private readonly ICurrentUser _currentUser;

    public OwnerProfileService(IApplicationDbContext db, ICurrentUser currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    public async Task<OwnerProfileDto> GetForCurrentUserAsync(CancellationToken cancellationToken = default)
    {
        if (_currentUser.Role != UserRole.Owner && _currentUser.Role != UserRole.Admin)
            throw new UnauthorizedAccessException("Profile is only available for store owners.");

        var user = await _db.Users.AsNoTracking()
            .FirstOrDefaultAsync(u => u.Id == _currentUser.UserId && u.IsActive, cancellationToken)
            ?? throw new InvalidOperationException("User not found.");

        var store = await _db.Stores.AsNoTracking()
            .Where(s => s.OwnerId == user.Id && s.IsActive)
            .OrderBy(s => s.CreatedAtUtc)
            .FirstOrDefaultAsync(cancellationToken);

        return ToDto(user, store);
    }

    public async Task<OwnerProfileDto> UpdateForCurrentUserAsync(
        UpdateOwnerProfileRequest request,
        CancellationToken cancellationToken = default)
    {
        if (_currentUser.Role != UserRole.Owner && _currentUser.Role != UserRole.Admin)
            throw new UnauthorizedAccessException("Profile is only available for store owners.");

        var fullName = request.FullName?.Trim();
        if (string.IsNullOrWhiteSpace(fullName))
            throw new InvalidOperationException("Name is required.");

        var email = request.Email?.Trim().ToLowerInvariant();
        if (string.IsNullOrWhiteSpace(email))
            throw new InvalidOperationException("Email is required.");

        var user = await _db.Users
            .FirstOrDefaultAsync(u => u.Id == _currentUser.UserId && u.IsActive, cancellationToken)
            ?? throw new InvalidOperationException("User not found.");

        var emailTaken = await _db.Users.AnyAsync(
            u => u.Email == email && u.Id != user.Id,
            cancellationToken);
        if (emailTaken)
            throw new InvalidOperationException("Email is already in use.");

        user.FullName = fullName;
        user.Email = email;
        user.PhoneNumber = string.IsNullOrWhiteSpace(request.PhoneNumber) ? null : request.PhoneNumber.Trim();
        user.RestockSaveToDatabaseEnabled = request.RestockSaveToDatabaseEnabled;
        user.UiThemeBackground = NormalizeThemeColor(request.UiThemeBackground, "Background");
        user.UiThemeSurface = NormalizeThemeColor(request.UiThemeSurface, "Surface");
        user.UiThemeAccent = NormalizeThemeColor(request.UiThemeAccent, "Accent");

        var store = await _db.Stores
            .Where(s => s.OwnerId == user.Id && s.IsActive)
            .OrderBy(s => s.CreatedAtUtc)
            .FirstOrDefaultAsync(cancellationToken);

        if (store is not null)
        {
            var storeName = request.StoreName?.Trim();
            if (string.IsNullOrWhiteSpace(storeName))
                throw new InvalidOperationException("Store name is required.");

            store.Name = storeName;
            store.AddressLine1 = string.IsNullOrWhiteSpace(request.AddressLine1) ? null : request.AddressLine1.Trim();
            store.City = string.IsNullOrWhiteSpace(request.City) ? null : request.City.Trim();
            store.PostalCode = string.IsNullOrWhiteSpace(request.PostalCode) ? null : request.PostalCode.Trim();
            store.PhoneNumber = string.IsNullOrWhiteSpace(request.StorePhoneNumber)
                ? null
                : request.StorePhoneNumber.Trim();
        }

        await _db.SaveChangesAsync(cancellationToken);

        return ToDto(user, store);
    }

    private static string? NormalizeThemeColor(string? raw, string label)
    {
        if (string.IsNullOrWhiteSpace(raw))
            return null;

        var value = raw.Trim();
        if (!HexColorRegex.IsMatch(value))
            throw new InvalidOperationException($"{label} color must be a hex value like #060608.");

        return value.ToUpperInvariant();
    }

    private static OwnerProfileDto ToDto(Domain.Entities.User user, Domain.Entities.Store? store) =>
        new(
            user.Id,
            user.FullName,
            user.Email,
            user.PhoneNumber,
            store?.Id,
            store?.Name,
            store?.AddressLine1,
            store?.City,
            store?.PostalCode,
            store?.PhoneNumber,
            user.RestockSaveToDatabaseEnabled,
            user.UiThemeBackground,
            user.UiThemeSurface,
            user.UiThemeAccent);
}
