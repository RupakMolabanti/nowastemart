using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Application.Customer.Interfaces;
using Supermarket.Application.Customer.Models;
using Supermarket.Application.Notifications.Interfaces;
using Supermarket.Domain.Entities;
using Supermarket.Domain.Enums;

namespace Supermarket.Infrastructure.Customer;

public sealed class StockWatchService : IStockWatchService
{
    private readonly IApplicationDbContext _db;
    private readonly ICurrentUser _currentUser;
    private readonly ICustomerPushService _push;
    private readonly ILogger<StockWatchService> _logger;

    public StockWatchService(
        IApplicationDbContext db,
        ICurrentUser currentUser,
        ICustomerPushService push,
        ILogger<StockWatchService> logger)
    {
        _db = db;
        _currentUser = currentUser;
        _push = push;
        _logger = logger;
    }

    public async Task<StockWatchListDto> WatchAsync(Guid productId, CancellationToken cancellationToken = default)
    {
        EnsureCustomer();

        var product = await _db.Products.AsNoTracking()
            .Include(p => p.Store)
            .FirstOrDefaultAsync(p => p.Id == productId && p.IsActive, cancellationToken)
            ?? throw new InvalidOperationException("Product not found.");

        var onHand = await _db.Inventory.AsNoTracking()
            .Where(i => i.ProductId == productId)
            .SumAsync(i => i.Quantity - i.ReservedQuantity, cancellationToken);

        if (onHand > 0)
            throw new InvalidOperationException("This product is already in stock — add it to your list instead.");

        var exists = await _db.StockWatches.AnyAsync(
            w => w.CustomerId == _currentUser.UserId && w.ProductId == productId,
            cancellationToken);

        if (!exists)
        {
            _db.StockWatches.Add(new StockWatch
            {
                CustomerId = _currentUser.UserId,
                ProductId = product.Id
            });
            await _db.SaveChangesAsync(cancellationToken);
        }

        return await ListMineAsync(cancellationToken);
    }

    public async Task<StockWatchListDto> UnwatchAsync(Guid productId, CancellationToken cancellationToken = default)
    {
        EnsureCustomer();
        var row = await _db.StockWatches
            .FirstOrDefaultAsync(w => w.CustomerId == _currentUser.UserId && w.ProductId == productId, cancellationToken);
        if (row is not null)
        {
            _db.StockWatches.Remove(row);
            await _db.SaveChangesAsync(cancellationToken);
        }
        return await ListMineAsync(cancellationToken);
    }

    public async Task<StockWatchListDto> ListMineAsync(CancellationToken cancellationToken = default)
    {
        EnsureCustomer();
        var items = await _db.StockWatches.AsNoTracking()
            .Where(w => w.CustomerId == _currentUser.UserId)
            .OrderByDescending(w => w.CreatedAtUtc)
            .Select(w => new StockWatchDto(
                w.Id,
                w.ProductId,
                w.Product.StoreId,
                w.Product.Name,
                w.Product.Store.Name,
                w.Product.ImageUrl,
                w.CreatedAtUtc))
            .ToListAsync(cancellationToken);

        return new StockWatchListDto(items);
    }

    public async Task NotifyBackInStockAsync(Guid productId, CancellationToken cancellationToken = default)
    {
        var watches = await _db.StockWatches
            .Where(w => w.ProductId == productId)
            .ToListAsync(cancellationToken);

        if (watches.Count == 0)
            return;

        var product = await _db.Products.AsNoTracking()
            .Include(p => p.Store)
            .FirstOrDefaultAsync(p => p.Id == productId, cancellationToken);

        if (product is null)
        {
            _db.StockWatches.RemoveRange(watches);
            await _db.SaveChangesAsync(cancellationToken);
            return;
        }

        var title = "Back in stock";
        var message = $"{product.Name} is available again at {product.Store.Name}.";

        foreach (var watch in watches)
        {
            try
            {
                await _push.NotifyCustomerAsync(watch.CustomerId, title, message, cancellationToken);
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Back-in-stock notify failed for customer {CustomerId}", watch.CustomerId);
            }
        }

        _db.StockWatches.RemoveRange(watches);
        await _db.SaveChangesAsync(cancellationToken);
    }

    private void EnsureCustomer()
    {
        if (_currentUser.Role != UserRole.Customer)
            throw new UnauthorizedAccessException("Customer access required.");
    }
}
