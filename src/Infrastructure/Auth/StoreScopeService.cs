using Microsoft.EntityFrameworkCore;
using Supermarket.Application.Auth.Interfaces;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Domain.Enums;

namespace Supermarket.Infrastructure.Auth;

public sealed class StoreScopeService : IStoreScopeService
{
    private readonly IApplicationDbContext _db;
    private readonly ICurrentUser _currentUser;

    public StoreScopeService(IApplicationDbContext db, ICurrentUser currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    public bool CanAccessAllStores => _currentUser.Role == UserRole.Admin;

    public async Task<IReadOnlyList<Guid>> GetAccessibleStoreIdsAsync(CancellationToken cancellationToken = default)
    {
        if (_currentUser.Role == UserRole.Admin)
        {
            return await _db.Stores.AsNoTracking().Select(s => s.Id).ToListAsync(cancellationToken);
        }

        if (_currentUser.Role == UserRole.Owner)
        {
            return await _db.Stores.AsNoTracking()
                .Where(s => s.OwnerId == _currentUser.UserId)
                .Select(s => s.Id)
                .ToListAsync(cancellationToken);
        }

        return Array.Empty<Guid>();
    }

    public async Task EnsureCanAccessStoreAsync(Guid storeId, CancellationToken cancellationToken = default)
    {
        if (CanAccessAllStores) return;

        if (_currentUser.Role == UserRole.Owner)
        {
            var ok = await _db.Stores.AsNoTracking().AnyAsync(
                s => s.Id == storeId && s.OwnerId == _currentUser.UserId,
                cancellationToken);

            if (!ok) throw new UnauthorizedAccessException("You do not have access to this store.");
            return;
        }

        throw new UnauthorizedAccessException("You do not have access to this store.");
    }
}
