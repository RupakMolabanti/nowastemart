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

        if (productId == Guid.Empty)
            throw new InvalidOperationException("Product not found.");

        // Prefer the active catalog row (same as product details). Banner/search can still
        // point at a merged/inactive id — resolve before saving the watch.
        var product = await _db.Products.AsNoTracking()
            .FirstOrDefaultAsync(p => p.Id == productId, cancellationToken)
            ?? throw new InvalidOperationException("Product not found.");

        if (!product.IsActive)
        {
            Domain.Entities.Product? replacement = null;
            var barcode = (product.Barcode ?? string.Empty).Trim();
            if (barcode.Length >= 8)
            {
                replacement = await _db.Products.AsNoTracking()
                    .Where(p => p.StoreId == product.StoreId && p.IsActive && p.Barcode != null && p.Barcode == barcode)
                    .OrderByDescending(p => p.UpdatedAtUtc ?? p.CreatedAtUtc)
                    .FirstOrDefaultAsync(cancellationToken);
            }
            if (replacement is null)
            {
                var sku = (product.Sku ?? string.Empty).Trim();
                if (!string.IsNullOrWhiteSpace(sku))
                {
                    replacement = await _db.Products.AsNoTracking()
                        .Where(p => p.StoreId == product.StoreId && p.IsActive && p.Sku != null && p.Sku == sku)
                        .OrderByDescending(p => p.UpdatedAtUtc ?? p.CreatedAtUtc)
                        .FirstOrDefaultAsync(cancellationToken);
                }
            }
            product = replacement ?? throw new InvalidOperationException("This product is no longer available.");
        }

        // Do not reject "already in stock" — the shopper UI can show OOS while reserved/lot
        // math briefly disagrees. Watches only fire on a true 0 → in-stock transition.

        var exists = await _db.StockWatches.AnyAsync(
            w => w.CustomerId == _currentUser.UserId && w.ProductId == product.Id,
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
                await _push.NotifyCustomerAsync(
                    watch.CustomerId,
                    title,
                    message,
                    cancellationToken,
                    NotificationType.System);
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
