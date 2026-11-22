using FluentValidation;
using Microsoft.EntityFrameworkCore;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Application.Common.Models;
using Supermarket.Application.Stores.Interfaces;
using Supermarket.Domain.Entities;
using Supermarket.Domain.Enums;

namespace Supermarket.Infrastructure.Stores;

public sealed class StoreProvisioningService : IStoreProvisioningService
{
    private readonly IApplicationDbContext _db;
    private readonly ICurrentUser _currentUser;
    private readonly IValidator<CreateStoreRequest> _validator;
    private readonly IStoreGeocoder _geocoder;

    public StoreProvisioningService(
        IApplicationDbContext db,
        ICurrentUser currentUser,
        IValidator<CreateStoreRequest> validator,
        IStoreGeocoder geocoder)
    {
        _db = db;
        _currentUser = currentUser;
        _validator = validator;
        _geocoder = geocoder;
    }

    public async Task<StoreSelectionDto> CreateForCurrentOwnerAsync(
        CreateStoreRequest request,
        CancellationToken cancellationToken = default)
    {
        await _validator.ValidateAndThrowAsync(request, cancellationToken);
        if (_currentUser.Role != UserRole.Owner)
            throw new UnauthorizedAccessException("Only store owners can create a store this way.");

        var storeCode = request.StoreCode.Trim().ToLowerInvariant();

        var alreadyHasStore = await _db.Stores.AnyAsync(
            s => s.OwnerId == _currentUser.UserId,
            cancellationToken);

        if (alreadyHasStore)
            throw new InvalidOperationException("You already have a store. Each owner account can own one store.");

        var codeTaken = await _db.Stores.AnyAsync(
            s => s.ExternalStoreCode == storeCode,
            cancellationToken);

        if (codeTaken)
            throw new InvalidOperationException($"Store code '{storeCode}' is already in use. Choose another code.");

        var addressLine1 = string.IsNullOrWhiteSpace(request.AddressLine1) ? null : request.AddressLine1.Trim();
        var city = string.IsNullOrWhiteSpace(request.City) ? null : request.City.Trim();

        var store = new Store
        {
            OwnerId = _currentUser.UserId,
            Name = request.Name.Trim(),
            ExternalStoreCode = storeCode,
            City = city,
            AddressLine1 = addressLine1,
            PhoneNumber = string.IsNullOrWhiteSpace(request.PhoneNumber) ? null : request.PhoneNumber.Trim(),
            Description = string.IsNullOrWhiteSpace(request.Description) ? null : request.Description.Trim(),
            IsActive = true
        };

        var pin = await _geocoder.GeocodeAsync(addressLine1, city, postalCode: null, cancellationToken);
        if (pin is not null)
        {
            store.Latitude = pin.Value.Latitude;
            store.Longitude = pin.Value.Longitude;
        }

        _db.Stores.Add(store);
        await _db.SaveChangesAsync(cancellationToken);

        return new StoreSelectionDto(
            store.Id,
            store.Name,
            store.City,
            store.AddressLine1,
            store.PostalCode,
            store.PhoneNumber,
            store.LogoUrl,
            store.Latitude,
            store.Longitude);
    }
}
