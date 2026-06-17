using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Supermarket.Application.Comms.Interfaces;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Application.Customer.Interfaces;
using Supermarket.Application.Customer.Models;
using Supermarket.Application.PickupVisits.Interfaces;
using Supermarket.Domain.Entities;
using Supermarket.Domain.Enums;
using Supermarket.Infrastructure.PickupVisits;

namespace Supermarket.Infrastructure.Customer;

public sealed class CustomerCommerceService : ICustomerCommerceService
{
    private readonly IApplicationDbContext _db;
    private readonly ICurrentUser _currentUser;
    private readonly IEmailSender _emailSender;
    private readonly ILogger<CustomerCommerceService> _logger;

    public CustomerCommerceService(
        IApplicationDbContext db,
        ICurrentUser currentUser,
        IEmailSender emailSender,
        ILogger<CustomerCommerceService> logger)
    {
        _db = db;
        _currentUser = currentUser;
        _emailSender = emailSender;
        _logger = logger;
    }

    private void EnsureCustomer()
    {
        if (_currentUser.Role != UserRole.Customer)
            throw new UnauthorizedAccessException("Customer access required.");
    }

    public async Task<CartDto> AddToCartAsync(Guid productId, int quantity, CancellationToken cancellationToken = default)
    {
        EnsureCustomer();

        if (quantity <= 0)
            throw new InvalidOperationException("Quantity must be greater than 0.");

        var customerId = _currentUser.UserId;

        var product = await _db.Products
            .AsNoTracking()
            .FirstOrDefaultAsync(p => p.Id == productId && p.IsActive, cancellationToken);

        if (product is null)
            throw new InvalidOperationException("Product not found.");

        var storeId = product.StoreId;

        var available = await _db.Inventory
            .Where(i => i.ProductId == productId)
            .SumAsync(i => i.Quantity - i.ReservedQuantity, cancellationToken);

        if (available < quantity)
            throw new InvalidOperationException("Not enough stock.");

        var cart = await _db.Carts
            .Include(c => c.Items)
            .FirstOrDefaultAsync(c => c.CustomerId == customerId && c.StoreId == storeId && c.IsActive, cancellationToken);

        if (cart is null)
        {
            cart = new Cart
            {
                CustomerId = customerId,
                StoreId = storeId,
                IsActive = true
            };

            _db.Carts.Add(cart);
        }

        var item = cart.Items.FirstOrDefault(i => i.ProductId == productId);
        if (item is null)
        {
            cart.Items.Add(new CartItem
            {
                ProductId = productId,
                Quantity = quantity
            });
        }
        else
        {
            item.Quantity = quantity;
        }

        await _db.SaveChangesAsync(cancellationToken);

        return await GetActiveCartAsync(storeId, cancellationToken)
               ?? throw new InvalidOperationException("Cart was not created.");
    }

    public async Task<CartDto> UpdateCartItemAsync(Guid productId, int quantity, CancellationToken cancellationToken = default)
    {
        EnsureCustomer();

        if (quantity <= 0)
            throw new InvalidOperationException("Quantity must be greater than 0.");

        var product = await _db.Products.AsNoTracking()
            .FirstOrDefaultAsync(p => p.Id == productId && p.IsActive, cancellationToken);

        if (product is null)
            throw new InvalidOperationException("Product not found.");

        var cart = await _db.Carts
            .Include(c => c.Items)
            .FirstOrDefaultAsync(c => c.CustomerId == _currentUser.UserId && c.StoreId == product.StoreId && c.IsActive, cancellationToken);

        if (cart is null)
            throw new InvalidOperationException("Active cart not found.");

        var item = cart.Items.FirstOrDefault(i => i.ProductId == productId);
        if (item is null)
            throw new InvalidOperationException("Cart item not found.");

        var available = await _db.Inventory
            .Where(i => i.ProductId == productId)
            .SumAsync(i => i.Quantity - i.ReservedQuantity, cancellationToken);

        if (available < quantity)
            throw new InvalidOperationException("Not enough stock.");

        item.Quantity = quantity;
        await _db.SaveChangesAsync(cancellationToken);

        return await GetActiveCartAsync(product.StoreId, cancellationToken)
               ?? throw new InvalidOperationException("Cart not found after update.");
    }

    public async Task<CartDto> RemoveFromCartAsync(Guid productId, CancellationToken cancellationToken = default)
    {
        EnsureCustomer();

        var product = await _db.Products.AsNoTracking()
            .FirstOrDefaultAsync(p => p.Id == productId && p.IsActive, cancellationToken);

        if (product is null)
            throw new InvalidOperationException("Product not found.");

        var cart = await _db.Carts
            .Include(c => c.Items)
            .FirstOrDefaultAsync(c => c.CustomerId == _currentUser.UserId && c.StoreId == product.StoreId && c.IsActive, cancellationToken);

        if (cart is null)
            throw new InvalidOperationException("Active cart not found.");

        var item = cart.Items.FirstOrDefault(i => i.ProductId == productId);
        if (item is null)
            throw new InvalidOperationException("Cart item not found.");

        _db.CartItems.Remove(item);
        await _db.SaveChangesAsync(cancellationToken);

        return await GetActiveCartAsync(product.StoreId, cancellationToken)
               ?? new CartDto(cart.Id, cart.StoreId, Array.Empty<CartItemDto>());
    }

    public async Task<CartDto?> GetActiveCartAsync(Guid storeId, CancellationToken cancellationToken = default)
    {
        if (_currentUser.Role != UserRole.Customer)
            throw new UnauthorizedAccessException("Customer access required.");

        var customerId = _currentUser.UserId;

        var cart = await _db.Carts
            .AsNoTracking()
            .Include(c => c.Items)
            .FirstOrDefaultAsync(c => c.CustomerId == customerId && c.StoreId == storeId && c.IsActive, cancellationToken);

        if (cart is null) return null;

        var items = cart.Items
            .Select(i => new CartItemDto(i.ProductId, i.Quantity))
            .ToList();

        return new CartDto(cart.Id, cart.StoreId, items);
    }

    public async Task<WishlistDto> AddToWishlistAsync(Guid productId, CancellationToken cancellationToken = default)
    {
        EnsureCustomer();

        var product = await _db.Products.AsNoTracking()
            .FirstOrDefaultAsync(p => p.Id == productId && p.IsActive, cancellationToken);

        if (product is null)
            throw new InvalidOperationException("Product not found.");

        var existing = await _db.WishlistItems
            .FirstOrDefaultAsync(w => w.CustomerId == _currentUser.UserId && w.ProductId == productId, cancellationToken);

        if (existing is null)
        {
            _db.WishlistItems.Add(new WishlistItem
            {
                CustomerId = _currentUser.UserId,
                ProductId = productId
            });

            await _db.SaveChangesAsync(cancellationToken);
        }

        return await GetWishlistAsync(cancellationToken);
    }

    public async Task<WishlistDto> RemoveFromWishlistAsync(Guid productId, CancellationToken cancellationToken = default)
    {
        EnsureCustomer();

        var existing = await _db.WishlistItems
            .FirstOrDefaultAsync(w => w.CustomerId == _currentUser.UserId && w.ProductId == productId, cancellationToken);

        if (existing is not null)
        {
            _db.WishlistItems.Remove(existing);
            await _db.SaveChangesAsync(cancellationToken);
        }

        return await GetWishlistAsync(cancellationToken);
    }

    public async Task<WishlistDto> GetWishlistAsync(CancellationToken cancellationToken = default)
    {
        EnsureCustomer();

        var items = await _db.WishlistItems
            .AsNoTracking()
            .Where(w => w.CustomerId == _currentUser.UserId)
            .Select(w => new WishlistItemDto(w.ProductId))
            .ToListAsync(cancellationToken);

        return new WishlistDto(_currentUser.UserId, items);
    }

    public async Task<PickupVisitDto> SchedulePickupAsync(
        Guid storeId,
        DateTime plannedPickupAtUtc,
        string? notes = null,
        CancellationToken cancellationToken = default)
    {
        EnsureCustomer();

        if (plannedPickupAtUtc <= DateTime.UtcNow.AddMinutes(-5))
            throw new InvalidOperationException("Pickup time must be in the future.");

        var customerId = _currentUser.UserId;

        var store = await _db.Stores.AsNoTracking()
            .FirstOrDefaultAsync(s => s.Id == storeId && s.IsActive, cancellationToken)
            ?? throw new InvalidOperationException("Store not found.");

        var customer = await _db.Users.AsNoTracking()
            .FirstOrDefaultAsync(u => u.Id == customerId && u.IsActive, cancellationToken)
            ?? throw new InvalidOperationException("Customer not found.");

        var cart = await _db.Carts
            .Include(c => c.Items)
            .FirstOrDefaultAsync(c => c.CustomerId == customerId && c.StoreId == storeId && c.IsActive, cancellationToken);

        if (cart is null || cart.Items.Count == 0)
            throw new InvalidOperationException("Add products to your list before scheduling a visit.");

        var productIds = cart.Items.Select(i => i.ProductId).Distinct().ToList();
        var products = await _db.Products.AsNoTracking()
            .Where(p => productIds.Contains(p.Id))
            .ToDictionaryAsync(p => p.Id, cancellationToken);

        var visit = new PickupVisit
        {
            CustomerId = customerId,
            StoreId = storeId,
            PlannedPickupAtUtc = plannedPickupAtUtc.ToUniversalTime(),
            SubmittedAtUtc = DateTime.UtcNow,
            Status = PickupVisitStatus.Scheduled,
            CustomerNotes = string.IsNullOrWhiteSpace(notes) ? null : notes.Trim()
        };

        foreach (var cartItem in cart.Items)
        {
            if (!products.TryGetValue(cartItem.ProductId, out var product))
                throw new InvalidOperationException($"Product {cartItem.ProductId} is no longer available.");

            visit.Items.Add(new PickupVisitItem
            {
                ProductId = product.Id,
                ProductName = product.Name,
                Quantity = cartItem.Quantity
            });
        }

        _db.PickupVisits.Add(visit);

        cart.IsActive = false;
        _db.CartItems.RemoveRange(cart.Items);

        var pickupLocal = visit.PlannedPickupAtUtc.ToLocalTime();
        var itemLines = visit.Items
            .Select(i => $"• {i.ProductName} × {i.Quantity}")
            .ToList();

        var customerContact = string.Join(
            " · ",
            new[] { customer.Email, customer.PhoneNumber }.Where(s => !string.IsNullOrWhiteSpace(s)));

        var message = $"""
            {customer.FullName} plans to visit and pay in store at {pickupLocal:ddd d MMM yyyy, h:mm tt}.

            Items requested:
            {string.Join(Environment.NewLine, itemLines)}
            {(string.IsNullOrWhiteSpace(customerContact) ? "" : $"{Environment.NewLine}Contact: {customerContact}")}
            {(string.IsNullOrWhiteSpace(visit.CustomerNotes) ? "" : $"{Environment.NewLine}Note: {visit.CustomerNotes}")}
            """.Trim();

        var notification = new Notification
        {
            UserId = store.OwnerId,
            Title = $"Pickup visit — {store.Name}",
            Message = message,
            Type = NotificationType.PickupVisit,
            IsRead = false,
            CreatedAtUtc = DateTime.UtcNow
        };

        _db.Notifications.Add(notification);
        await _db.SaveChangesAsync(cancellationToken);

        visit.Customer = customer;
        var dto = PickupVisitService.ToDto(visit, store.Name, includeCustomer: false);

        var ownerEmail = await _db.Users.AsNoTracking()
            .Where(u => u.Id == store.OwnerId)
            .Select(u => u.Email)
            .FirstOrDefaultAsync(cancellationToken);

        if (!string.IsNullOrWhiteSpace(ownerEmail))
        {
            try
            {
                await _emailSender.SendAsync(
                    ownerEmail,
                    $"Customer pickup scheduled — {store.Name}",
                    message,
                    cancellationToken);
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Pickup visit email failed for store {StoreId}", storeId);
            }
        }

        return dto;
    }

    public async Task<IReadOnlyList<PickupVisitDto>> GetMyPickupVisitsAsync(CancellationToken cancellationToken = default)
    {
        EnsureCustomer();

        var visits = await _db.PickupVisits.AsNoTracking()
            .Include(v => v.Items)
            .Include(v => v.Store)
            .Where(v => v.CustomerId == _currentUser.UserId)
            .OrderByDescending(v => v.SubmittedAtUtc)
            .Take(50)
            .ToListAsync(cancellationToken);

        return visits
            .Select(v => PickupVisitService.ToDto(v, v.Store.Name, includeCustomer: false))
            .ToList();
    }
}
