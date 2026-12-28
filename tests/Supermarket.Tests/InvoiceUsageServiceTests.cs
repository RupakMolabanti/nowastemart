using Supermarket.Domain.Entities;
using Supermarket.Domain.Enums;
using Supermarket.Infrastructure.Auth;
using Supermarket.Infrastructure.Inventory.Invoices;

namespace Supermarket.Tests;

public sealed class InvoiceUsageServiceTests
{
    [Fact]
    public async Task TryConsume_blocks_after_thirty_reads()
    {
        await using var db = TestDbFactory.Create();
        var owner = new User
        {
            Email = "invoice-limit@test.com",
            PasswordHash = "x",
            FullName = "O",
            Role = UserRole.Owner,
            IsActive = true
        };
        var store = new Store { OwnerId = owner.Id, Name = "S", IsActive = true };
        db.Users.Add(owner);
        db.Stores.Add(store);
        await db.SaveChangesAsync();

        var service = new InvoiceUsageService(db, new StoreScopeService(db, new FakeCurrentUser(owner.Id, UserRole.Owner)));

        for (var i = 0; i < 30; i++)
            await service.TryConsumeAsync(store.Id);

        var usage = await service.GetUsageAsync(store.Id);
        Assert.Equal(30, usage.Used);
        Assert.Equal(0, usage.Remaining);

        await Assert.ThrowsAsync<InvalidOperationException>(() => service.TryConsumeAsync(store.Id));
    }

    [Fact]
    public async Task EnsureAvailable_does_not_use_a_credit()
    {
        await using var db = TestDbFactory.Create();
        var owner = new User
        {
            Email = "invoice-check@test.com",
            PasswordHash = "x",
            FullName = "O",
            Role = UserRole.Owner,
            IsActive = true
        };
        var store = new Store { OwnerId = owner.Id, Name = "S", IsActive = true };
        db.Users.Add(owner);
        db.Stores.Add(store);
        await db.SaveChangesAsync();

        var service = new InvoiceUsageService(db, new StoreScopeService(db, new FakeCurrentUser(owner.Id, UserRole.Owner)));
        await service.EnsureAvailableAsync(store.Id);

        var usage = await service.GetUsageAsync(store.Id);
        Assert.Equal(0, usage.Used);
        Assert.Equal(30, usage.Remaining);
    }
}