using Microsoft.EntityFrameworkCore;
using Supermarket.Domain.Entities;
using Supermarket.Domain.Enums;
using Supermarket.Infrastructure.Profile;

namespace Supermarket.Tests;

public sealed class OwnerProfileServiceTests
{
    [Fact]
    public async Task GetForCurrentUser_returns_owner_and_linked_store()
    {
        var ownerId = Guid.NewGuid();
        var storeId = Guid.NewGuid();

        await using var db = TestDbFactory.Create();
        db.Users.Add(new User
        {
            Id = ownerId,
            Email = "owner@example.com",
            PasswordHash = "hash",
            FullName = "Ashok Owner",
            Role = UserRole.Owner,
            IsActive = true,
        });
        db.Stores.Add(new Store
        {
            Id = storeId,
            OwnerId = ownerId,
            Name = "Ashok Bombay",
            AddressLine1 = "3/198 Whitehorse Rd",
            City = "Blackburn",
            PostalCode = "3130",
            PhoneNumber = "0399990000",
            IsActive = true,
        });
        await db.SaveChangesAsync();

        var service = new OwnerProfileService(
            db,
            new FakeCurrentUser(ownerId, UserRole.Owner),
            new UnusedImageStorage());

        var profile = await service.GetForCurrentUserAsync();

        Assert.Equal(ownerId, profile.UserId);
        Assert.Equal("Ashok Owner", profile.FullName);
        Assert.Equal(storeId, profile.StoreId);
        Assert.Equal("Ashok Bombay", profile.StoreName);
        Assert.Equal("3130", profile.PostalCode);
        Assert.Equal("0399990000", profile.StorePhoneNumber);
    }

    private sealed class UnusedImageStorage : Supermarket.Application.Common.Interfaces.IImageStorageService
    {
        public Task<string> UploadProductImageAsync(Stream stream, string fileName, CancellationToken cancellationToken = default)
            => throw new NotSupportedException();

        public Task<string> UploadPosterBackgroundAsync(Stream stream, string fileName, CancellationToken cancellationToken = default)
            => throw new NotSupportedException();

        public Task<string> UploadStoreLogoAsync(Stream stream, string fileName, CancellationToken cancellationToken = default)
            => throw new NotSupportedException();

        public Task<string> UploadStoreBannerAsync(Stream stream, string fileName, CancellationToken cancellationToken = default)
            => throw new NotSupportedException();

        public Task<bool> EnsureProductImageVariantsAsync(string imageUrl, CancellationToken cancellationToken = default)
            => throw new NotSupportedException();
    }
}
