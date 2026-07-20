using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Application.Customer.Interfaces;
using Supermarket.Application.Customer.Models;
using Supermarket.Domain.Entities;
using Supermarket.Domain.Enums;

namespace Supermarket.Infrastructure.Customer;

public sealed class CustomerAddressService : ICustomerAddressService
{
    private readonly IApplicationDbContext _db;
    private readonly ICurrentUser _currentUser;

    public CustomerAddressService(IApplicationDbContext db, ICurrentUser currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    public async Task<IReadOnlyList<CustomerAddressDto>> ListAsync(CancellationToken cancellationToken = default)
    {
        EnsureCustomer();
        var rows = await _db.CustomerAddresses.AsNoTracking()
            .Where(a => a.CustomerId == _currentUser.UserId)
            .OrderByDescending(a => a.IsDefault)
            .ThenByDescending(a => a.UpdatedAtUtc ?? a.CreatedAtUtc)
            .ToListAsync(cancellationToken);
        return rows.Select(Map).ToList();
    }

    public async Task<CustomerAddressDto> CreateAsync(
        UpsertCustomerAddressRequest request,
        CancellationToken cancellationToken = default)
    {
        EnsureCustomer();
        var normalized = Normalize(request);
        var hasAny = await _db.CustomerAddresses.AnyAsync(a => a.CustomerId == _currentUser.UserId, cancellationToken);
        var makeDefault = normalized.IsDefault || !hasAny;

        if (makeDefault)
            await ClearDefaultsAsync(cancellationToken);

        var entity = new CustomerAddress
        {
            CustomerId = _currentUser.UserId,
            Label = normalized.Label,
            Line1 = normalized.Line1,
            Line2 = normalized.Line2,
            City = normalized.City,
            PostalCode = normalized.PostalCode,
            Phone = normalized.Phone,
            Latitude = normalized.Latitude,
            Longitude = normalized.Longitude,
            IsDefault = makeDefault
        };

        _db.CustomerAddresses.Add(entity);
        await _db.SaveChangesAsync(cancellationToken);
        return Map(entity);
    }

    public async Task<CustomerAddressDto> UpdateAsync(
        Guid addressId,
        UpsertCustomerAddressRequest request,
        CancellationToken cancellationToken = default)
    {
        EnsureCustomer();
        var entity = await _db.CustomerAddresses
            .FirstOrDefaultAsync(a => a.Id == addressId && a.CustomerId == _currentUser.UserId, cancellationToken)
            ?? throw new InvalidOperationException("Address not found.");

        var normalized = Normalize(request);
        if (normalized.IsDefault)
            await ClearDefaultsAsync(cancellationToken);

        entity.Label = normalized.Label;
        entity.Line1 = normalized.Line1;
        entity.Line2 = normalized.Line2;
        entity.City = normalized.City;
        entity.PostalCode = normalized.PostalCode;
        entity.Phone = normalized.Phone;
        entity.Latitude = normalized.Latitude;
        entity.Longitude = normalized.Longitude;
        entity.IsDefault = normalized.IsDefault;
        entity.UpdatedAtUtc = DateTime.UtcNow;

        if (!entity.IsDefault)
        {
            var hasDefault = await _db.CustomerAddresses.AnyAsync(
                a => a.CustomerId == _currentUser.UserId && a.Id != entity.Id && a.IsDefault,
                cancellationToken);
            if (!hasDefault)
                entity.IsDefault = true;
        }

        await _db.SaveChangesAsync(cancellationToken);
        return Map(entity);
    }

    public async Task DeleteAsync(Guid addressId, CancellationToken cancellationToken = default)
    {
        EnsureCustomer();
        var entity = await _db.CustomerAddresses
            .FirstOrDefaultAsync(a => a.Id == addressId && a.CustomerId == _currentUser.UserId, cancellationToken)
            ?? throw new InvalidOperationException("Address not found.");

        var wasDefault = entity.IsDefault;
        _db.CustomerAddresses.Remove(entity);
        await _db.SaveChangesAsync(cancellationToken);

        if (wasDefault)
        {
            var next = await _db.CustomerAddresses
                .Where(a => a.CustomerId == _currentUser.UserId)
                .OrderByDescending(a => a.UpdatedAtUtc ?? a.CreatedAtUtc)
                .FirstOrDefaultAsync(cancellationToken);
            if (next is not null)
            {
                next.IsDefault = true;
                next.UpdatedAtUtc = DateTime.UtcNow;
                await _db.SaveChangesAsync(cancellationToken);
            }
        }
    }

    private async Task ClearDefaultsAsync(CancellationToken cancellationToken)
    {
        var defaults = await _db.CustomerAddresses
            .Where(a => a.CustomerId == _currentUser.UserId && a.IsDefault)
            .ToListAsync(cancellationToken);
        foreach (var row in defaults)
            row.IsDefault = false;
    }

    private void EnsureCustomer()
    {
        if (_currentUser.Role != UserRole.Customer)
            throw new UnauthorizedAccessException("Customer access required.");
    }

    private static UpsertCustomerAddressRequest Normalize(UpsertCustomerAddressRequest request)
    {
        var label = string.IsNullOrWhiteSpace(request.Label) ? "Home" : request.Label.Trim();
        var line1 = (request.Line1 ?? string.Empty).Trim();
        var city = (request.City ?? string.Empty).Trim();
        var postal = (request.PostalCode ?? string.Empty).Trim();
        var phone = string.IsNullOrWhiteSpace(request.Phone) ? null : request.Phone.Trim();

        if (string.IsNullOrWhiteSpace(line1))
            throw new InvalidOperationException("Street address is required.");
        if (string.IsNullOrWhiteSpace(city))
            throw new InvalidOperationException("City is required.");
        if (string.IsNullOrWhiteSpace(postal))
            throw new InvalidOperationException("Postcode is required.");
        if (phone is not null && !IsValidPhone(phone))
            throw new InvalidOperationException("Enter a valid phone number (e.g. 04XX XXX XXX or +61…).");

        return request with
        {
            Label = label,
            Line1 = line1,
            Line2 = string.IsNullOrWhiteSpace(request.Line2) ? null : request.Line2.Trim(),
            City = city,
            PostalCode = postal,
            Phone = phone
        };
    }

    public static bool IsValidPhone(string phone)
    {
        var digits = Regex.Replace(phone.Trim(), @"[^\d+]", "");
        if (Regex.IsMatch(digits, @"^(\+?61|0)?4\d{8}$"))
            return true;
        return Regex.IsMatch(digits, @"^\+?[1-9]\d{7,14}$");
    }

    private static CustomerAddressDto Map(CustomerAddress a) =>
        new(a.Id, a.Label, a.Line1, a.Line2, a.City, a.PostalCode, a.Phone, a.Latitude, a.Longitude, a.IsDefault);
}
