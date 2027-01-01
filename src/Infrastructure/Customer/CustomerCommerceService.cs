using Supermarket.Application.Common;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Supermarket.Application.Comms.Interfaces;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Application.Customer;
using Supermarket.Application.Customer.Interfaces;
using Supermarket.Application.Customer.Models;
using Supermarket.Application.PickupVisits.Interfaces;
using Supermarket.Domain.Entities;
using Supermarket.Domain.Enums;
using Supermarket.Application.Orders.Interfaces;
using Supermarket.Application.Orders.Models;
using Supermarket.Infrastructure.PickupVisits;

namespace Supermarket.Infrastructure.Customer;

public sealed class CustomerCommerceService : ICustomerCommerceService
{
    private readonly IApplicationDbContext _db;
    private readonly ICurrentUser _currentUser;
    private readonly IEmailSender _emailSender;
    private readonly ILogger<CustomerCommerceService> _logger;
    private readonly IOrderService _orders;

    public CustomerCommerceService(
        IApplicationDbContext db,
        ICurrentUser currentUser,
        IEmailSender emailSender,
        ILogger<CustomerCommerceService> logger,
        IOrderService orders)
    {
        _db = db;
        _currentUser = currentUser;
        _emailSender = emailSender;
        _logger = logger;
        _orders = orders;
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

        if (available <= 0)
            throw new InvalidOperationException("This item is out of stock.");
        if (available < quantity)
            throw new InvalidOperationException($"Only {available} available in stock.");

        var cart = await _db.Carts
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

        var existingItems = await _db.CartItems
            .Where(i => i.CartId == cart.Id && i.ProductId == productId)
            .ToListAsync(cancellationToken);

        var currentQty = existingItems.Sum(i => i.Quantity);
        var newQty = currentQty + quantity;
        if (available < newQty)
            throw new InvalidOperationException($"Only {available} available in stock.");

        if (existingItems.Count == 0)
        {
            _db.CartItems.Add(new CartItem
            {
                CartId = cart.Id,
                ProductId = productId,
                Quantity = quantity
            });
        }
        else
        {
            var primary = existingItems[0];
            primary.Quantity = newQty;
            for (var idx = 1; idx < existingItems.Count; idx++)
                _db.CartItems.Remove(existingItems[idx]);
        }

        await _db.SaveChangesAsync(cancellationToken);

        // Skip unpaid-order recovery on mutate — Stripe lookups made Add feel laggy.
        return await GetActiveCartAsync(storeId, cancellationToken, recoverUnpaidOrders: false)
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

        var matchingItems = cart.Items.Where(i => i.ProductId == productId).ToList();
        if (matchingItems.Count == 0)
            throw new InvalidOperationException("Cart item not found.");

        var available = await _db.Inventory
            .Where(i => i.ProductId == productId)
            .SumAsync(i => i.Quantity - i.ReservedQuantity, cancellationToken);

        if (available <= 0)
            throw new InvalidOperationException("This item is out of stock.");
        if (available < quantity)
            throw new InvalidOperationException($"Only {available} available in stock.");

        matchingItems[0].Quantity = quantity;
        for (var idx = 1; idx < matchingItems.Count; idx++)
            _db.CartItems.Remove(matchingItems[idx]);
        await _db.SaveChangesAsync(cancellationToken);

        return await GetActiveCartAsync(product.StoreId, cancellationToken, recoverUnpaidOrders: false)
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

        var matchingItems = cart.Items.Where(i => i.ProductId == productId).ToList();
        if (matchingItems.Count == 0)
            throw new InvalidOperationException("Cart item not found.");

        foreach (var item in matchingItems)
            _db.CartItems.Remove(item);
        await _db.SaveChangesAsync(cancellationToken);

        return await GetActiveCartAsync(product.StoreId, cancellationToken, recoverUnpaidOrders: false)
               ?? new CartDto(cart.Id, cart.StoreId, "Store", Array.Empty<CartItemDto>(), 0m);
    }

    public async Task<CartDto?> GetActiveCartAsync(
        Guid storeId,
        CancellationToken cancellationToken = default,
        bool recoverUnpaidOrders = true)
    {
        if (_currentUser.Role != UserRole.Customer)
            throw new UnauthorizedAccessException("Customer access required.");

        var customerId = _currentUser.UserId;

        if (recoverUnpaidOrders)
        {
            await _orders.ReturnUnpaidOnlineOrdersToCartAsync(
                storeId == Guid.Empty ? null : storeId,
                cancellationToken);
        }

        if (storeId == Guid.Empty)
        {
            storeId = await _db.Carts.AsNoTracking()
                .Where(c => c.CustomerId == customerId && c.IsActive && c.Items.Any())
                .OrderByDescending(c => c.CreatedAtUtc)
                .Select(c => c.StoreId)
                .FirstOrDefaultAsync(cancellationToken);
            if (storeId == Guid.Empty)
                return null;
        }

        var cart = await _db.Carts
            .AsNoTracking()
            .Include(c => c.Items)
            .FirstOrDefaultAsync(c => c.CustomerId == customerId && c.StoreId == storeId && c.IsActive, cancellationToken);

        if (cart is null) return null;

        var store = await _db.Stores.AsNoTracking()
            .FirstOrDefaultAsync(s => s.Id == storeId, cancellationToken);

        var productIds = cart.Items.Select(i => i.ProductId).ToList();
        var products = await _db.Products.AsNoTracking()
            .Where(p => productIds.Contains(p.Id))
            .ToDictionaryAsync(p => p.Id, cancellationToken);

        var inventoryRows = await _db.Inventory.AsNoTracking()
            .Where(i => productIds.Contains(i.ProductId) && i.Quantity > i.ReservedQuantity)
            .Select(i => new
            {
                i.ProductId,
                Price = i.DiscountPercent > 0 ? i.DiscountedUnitPrice : i.Product.UnitPrice
            })
            .ToListAsync(cancellationToken);

        var discountedByProduct = inventoryRows
            .GroupBy(i => i.ProductId)
            .ToDictionary(g => g.Key, g => (decimal?)g.Min(x => x.Price));

        var items = cart.Items
            .GroupBy(i => i.ProductId)
            .Select(g =>
            {
                products.TryGetValue(g.Key, out var product);
                discountedByProduct.TryGetValue(g.Key, out var discounted);
                return new CartItemDto(
                    g.Key,
                    ProductDisplayNameCleaner.ForCustomer(product?.DisplayName, product?.Name) is { Length: > 0 } n ? n : "Product",
                    product?.Barcode,
                    product?.Sku,
                    CustomerItemMarkup.Apply(product?.UnitPrice ?? 0m),
                    CustomerItemMarkup.Apply(discounted),
                    g.Sum(x => x.Quantity),
                    product?.ImageUrl);
            })
            .ToList();

        var subtotal = items.Sum(i =>
        {
            var unit = i.DiscountedUnitPrice is > 0 ? i.DiscountedUnitPrice.Value : i.UnitPrice;
            return unit * i.Quantity;
        });

        return new CartDto(cart.Id, cart.StoreId, store?.Name ?? "Store", items, subtotal);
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
            .Join(
                _db.Products.AsNoTracking().Where(p => p.IsActive),
                w => w.ProductId,
                p => p.Id,
                (w, p) => new { w.ProductId, p })
            .Join(
                _db.Stores.AsNoTracking(),
                x => x.p.StoreId,
                s => s.Id,
                (x, s) => new WishlistItemDto(
                    x.p.Id,
                    x.p.Name,
                    x.p.Barcode,
                    x.p.Sku,
                    x.p.Category,
                    CustomerItemMarkup.Apply(x.p.UnitPrice),
                    x.p.StoreId,
                    s.Name,
                    x.p.ImageUrl))
            .ToListAsync(cancellationToken);

        return new WishlistDto(_currentUser.UserId, items);
    }

    public async Task<PickupVisitDto> SchedulePickupAsync(
        Guid storeId,
        DateTime plannedPickupAtUtc,
        string? notes = null,
        CancellationToken cancellationToken = default)
    {
        var order = await _orders.PlaceOrderAsync(
            new PlaceOrderRequest(
                storeId,
                FulfillmentType.StorePickup,
                PaymentMethod.OnlineCard,
                plannedPickupAtUtc,
                null,
                notes),
            cancellationToken);

        return OrderToPickupVisitDto(order);
    }

    public async Task<IReadOnlyList<PickupVisitDto>> GetMyPickupVisitsAsync(CancellationToken cancellationToken = default)
    {
        EnsureCustomer();

        var orders = await _orders.GetMyOrdersAsync(cancellationToken);
        return orders
            .Where(o => o.FulfillmentType == FulfillmentType.StorePickup)
            .Select(OrderToPickupVisitDto)
            .ToList();
    }

    private static PickupVisitDto OrderToPickupVisitDto(CustomerOrderDto order)
    {
        var status = order.Status switch
        {
            OrderStatus.Cancelled => PickupVisitStatus.Cancelled,
            OrderStatus.Delivered => PickupVisitStatus.Completed,
            _ => PickupVisitStatus.Scheduled
        };

        var items = order.Items
            .Select(i => new PickupVisitItemDto(i.ProductId, i.ProductName, i.Quantity))
            .ToList();

        return new PickupVisitDto(
            order.OrderId,
            order.StoreId,
            order.StoreName,
            order.PlannedPickupAtUtc ?? order.PlacedAtUtc,
            status,
            order.PlacedAtUtc,
            items);
    }
}
