using System.Security.Cryptography;
using Microsoft.EntityFrameworkCore;
using Supermarket.Application.Common;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Application.Customer;
using Supermarket.Application.Groups.Interfaces;
using Supermarket.Application.Groups.Models;
using Supermarket.Application.Notifications.Interfaces;
using Supermarket.Domain.Entities;
using Supermarket.Domain.Enums;

namespace Supermarket.Infrastructure.Customer;

public sealed class GroupOrderService : IGroupOrderService
{
    public const int MaxMembers = 8;
    public const int MaxOpenOrders = 5;

    private readonly IApplicationDbContext _db;
    private readonly ICurrentUser _currentUser;
    private readonly ICustomerPushService _push;

    public GroupOrderService(
        IApplicationDbContext db,
        ICurrentUser currentUser,
        ICustomerPushService push)
    {
        _db = db;
        _currentUser = currentUser;
        _push = push;
    }

    public async Task<IReadOnlyList<GroupSummaryDto>> ListMineAsync(CancellationToken cancellationToken = default)
    {
        EnsureCustomer();
        var userId = _currentUser.UserId;
        var groups = await _db.CustomerGroups.AsNoTracking()
            .Where(g => g.Members.Any(m => m.UserId == userId))
            .Select(g => new
            {
                g.Id,
                g.Name,
                g.HostUserId,
                HostName = g.Host.FullName,
                g.IsClosed,
                MemberCount = g.Members.Count,
                OpenOrderCount = g.Orders.Count(o => o.Status != GroupOrderStatus.Placed && o.Items.Any())
            })
            .OrderBy(g => g.Name)
            .ToListAsync(cancellationToken);

        return groups.Select(g => new GroupSummaryDto(
            g.Id,
            g.Name,
            FirstName(g.HostName),
            g.MemberCount,
            g.OpenOrderCount,
            g.HostUserId == userId,
            g.IsClosed)).ToList();
    }

    public async Task<GroupDetailDto> CreateAsync(string name, CancellationToken cancellationToken = default)
    {
        EnsureCustomer();
        var clean = CleanName(name);
        var group = new CustomerGroup
        {
            HostUserId = _currentUser.UserId,
            Name = clean,
            InviteToken = NewToken(),
            InviteEnabled = true
        };
        group.Members.Add(new CustomerGroupMember { UserId = _currentUser.UserId });
        _db.CustomerGroups.Add(group);
        await _db.SaveChangesAsync(cancellationToken);
        return await GetAsync(group.Id, cancellationToken);
    }

    public async Task<GroupDetailDto> GetAsync(Guid groupId, CancellationToken cancellationToken = default)
    {
        EnsureCustomer();
        await ReleaseStaleCheckoutsAsync(groupId, cancellationToken);
        return await BuildDetailAsync(groupId, null, cancellationToken);
    }

    public async Task<GroupInvitePreviewDto> PreviewInviteAsync(string token, CancellationToken cancellationToken = default)
    {
        var group = await FindByTokenAsync(token, cancellationToken);
        if (group is null)
            return new GroupInvitePreviewDto("Group Cart", "Host", 0, false, "This invite link is not valid.");
        if (group.IsClosed)
            return new GroupInvitePreviewDto(group.Name, FirstName(group.Host.FullName), group.Members.Count, false, "This Group Cart is closed.");
        if (!group.InviteEnabled)
            return new GroupInvitePreviewDto(group.Name, FirstName(group.Host.FullName), group.Members.Count, false, "This invite link is turned off.");
        if (group.Members.Count >= MaxMembers)
            return new GroupInvitePreviewDto(group.Name, FirstName(group.Host.FullName), group.Members.Count, false, "This Group Cart is full.");

        return new GroupInvitePreviewDto(group.Name, FirstName(group.Host.FullName), group.Members.Count, true, null);
    }

    public async Task<GroupDetailDto> JoinAsync(string token, CancellationToken cancellationToken = default)
    {
        EnsureCustomer();
        var group = await _db.CustomerGroups
            .Include(g => g.Members)
            .FirstOrDefaultAsync(g => g.InviteToken == token, cancellationToken)
            ?? throw new InvalidOperationException("This invite link is not valid.");

        if (group.IsClosed)
            throw new InvalidOperationException("This Group Cart is closed.");
        if (!group.InviteEnabled)
            throw new InvalidOperationException("This invite link is turned off.");
        if (group.Members.Any(m => m.UserId == _currentUser.UserId))
            return await GetAsync(group.Id, cancellationToken);
        if (group.Members.Count >= MaxMembers)
            throw new InvalidOperationException("This Group Cart is full.");

        _db.CustomerGroupMembers.Add(new CustomerGroupMember { GroupId = group.Id, UserId = _currentUser.UserId });
        await _db.SaveChangesAsync(cancellationToken);

        var joiner = await _db.Users.AsNoTracking().FirstAsync(u => u.Id == _currentUser.UserId, cancellationToken);
        foreach (var member in group.Members.Where(m => m.UserId != _currentUser.UserId))
        {
            await NotifyAsync(member.UserId, "New Group Cart member", $"{FirstName(joiner.FullName)} joined {group.Name}.", cancellationToken);
        }

        return await GetAsync(group.Id, cancellationToken);
    }

    public async Task<GroupDetailDto> RenameAsync(Guid groupId, string name, CancellationToken cancellationToken = default)
    {
        var group = await RequireHostAsync(groupId, cancellationToken);
        group.Name = CleanName(name);
        group.UpdatedAtUtc = DateTime.UtcNow;
        await _db.SaveChangesAsync(cancellationToken);
        return await GetAsync(groupId, cancellationToken);
    }

    public async Task<GroupDetailDto> RotateInviteAsync(Guid groupId, CancellationToken cancellationToken = default)
    {
        var group = await RequireHostAsync(groupId, cancellationToken);
        group.InviteToken = NewToken();
        group.InviteEnabled = true;
        group.UpdatedAtUtc = DateTime.UtcNow;
        await _db.SaveChangesAsync(cancellationToken);
        return await GetAsync(groupId, cancellationToken);
    }

    public async Task<GroupDetailDto> SetInviteEnabledAsync(Guid groupId, bool enabled, CancellationToken cancellationToken = default)
    {
        var group = await RequireHostAsync(groupId, cancellationToken);
        group.InviteEnabled = enabled;
        group.UpdatedAtUtc = DateTime.UtcNow;
        await _db.SaveChangesAsync(cancellationToken);
        return await GetAsync(groupId, cancellationToken);
    }

    public async Task<GroupDetailDto> CloseAsync(Guid groupId, CancellationToken cancellationToken = default)
    {
        var group = await RequireHostAsync(groupId, cancellationToken);
        if (await _db.GroupOrders.AnyAsync(o => o.GroupId == groupId && o.Status == GroupOrderStatus.CheckingOut, cancellationToken))
            throw new InvalidOperationException("Finish or cancel the payment in progress before closing the Group Cart.");
        group.IsClosed = true;
        group.InviteEnabled = false;
        group.UpdatedAtUtc = DateTime.UtcNow;
        await _db.SaveChangesAsync(cancellationToken);
        return await GetAsync(groupId, cancellationToken);
    }

    public async Task LeaveAsync(Guid groupId, CancellationToken cancellationToken = default)
    {
        EnsureCustomer();
        var group = await RequireMemberGroupAsync(groupId, cancellationToken);
        if (group.HostUserId == _currentUser.UserId)
            throw new InvalidOperationException("The host can close the Group Cart instead of leaving.");
        if (await _db.GroupOrders.AnyAsync(
                o => o.GroupId == groupId && o.Status == GroupOrderStatus.CheckingOut && o.CheckoutUserId == _currentUser.UserId,
                cancellationToken))
            throw new InvalidOperationException("Finish or cancel your payment before leaving.");

        var member = await _db.CustomerGroupMembers.FirstAsync(
            m => m.GroupId == groupId && m.UserId == _currentUser.UserId,
            cancellationToken);
        _db.CustomerGroupMembers.Remove(member);

        var paying = await _db.GroupOrders
            .Where(o => o.GroupId == groupId && o.BackupPayerUserId == _currentUser.UserId && o.Status != GroupOrderStatus.Placed)
            .ToListAsync(cancellationToken);
        foreach (var order in paying)
        {
            if (order.Status == GroupOrderStatus.CheckingOut && order.CheckoutUserId == _currentUser.UserId)
                continue;
            order.BackupPayerUserId = null;
        }

        await _db.SaveChangesAsync(cancellationToken);
    }

    public async Task<GroupDetailDto> RemoveMemberAsync(Guid groupId, Guid memberUserId, CancellationToken cancellationToken = default)
    {
        var group = await RequireHostAsync(groupId, cancellationToken);
        if (memberUserId == group.HostUserId)
            throw new InvalidOperationException("The host stays in the Group Cart.");
        var member = await _db.CustomerGroupMembers.FirstOrDefaultAsync(
            m => m.GroupId == groupId && m.UserId == memberUserId,
            cancellationToken) ?? throw new InvalidOperationException("That person is not in this Group Cart.");
        _db.CustomerGroupMembers.Remove(member);

        var paying = await _db.GroupOrders
            .Where(o => o.GroupId == groupId && o.BackupPayerUserId == memberUserId && o.Status != GroupOrderStatus.Placed)
            .ToListAsync(cancellationToken);
        foreach (var order in paying)
        {
            if (order.Status == GroupOrderStatus.CheckingOut && order.CheckoutUserId == memberUserId)
                throw new InvalidOperationException("That person is paying for an order right now.");
            order.BackupPayerUserId = null;
        }

        await _db.SaveChangesAsync(cancellationToken);
        return await GetAsync(groupId, cancellationToken);
    }

    public async Task<GroupDetailDto> AddItemAsync(Guid groupId, Guid productId, int quantity, CancellationToken cancellationToken = default)
    {
        EnsureCustomer();
        if (quantity <= 0)
            throw new InvalidOperationException("Quantity must be greater than 0.");

        var group = await RequireMemberGroupAsync(groupId, cancellationToken);
        if (group.IsClosed)
            throw new InvalidOperationException("This Group Cart is closed.");

        var product = await _db.Products.AsNoTracking()
            .Include(p => p.Store)
            .FirstOrDefaultAsync(p => p.Id == productId && p.IsActive && p.Store.IsActive, cancellationToken)
            ?? throw new InvalidOperationException("Product not found.");

        var order = await _db.GroupOrders
            .Include(o => o.Items)
            .FirstOrDefaultAsync(
                o => o.GroupId == groupId && o.StoreId == product.StoreId && o.Status != GroupOrderStatus.Placed,
                cancellationToken);

        if (order is { Status: GroupOrderStatus.CheckingOut })
            throw new InvalidOperationException($"{product.Store.Name} is being paid for. Wait until that payment finishes.");

        if (order is null)
        {
            var openCount = await _db.GroupOrders.CountAsync(
                o => o.GroupId == groupId && o.Status != GroupOrderStatus.Placed && o.Items.Any(),
                cancellationToken);
            if (openCount >= MaxOpenOrders)
                throw new InvalidOperationException("This Group Cart already has 5 open store orders. Check one out before adding another store.");

            order = new GroupOrder { GroupId = groupId, StoreId = product.StoreId };
            _db.GroupOrders.Add(order);
            await _db.SaveChangesAsync(cancellationToken);
        }

        var already = order.Items.Where(i => i.ProductId == productId).Sum(i => i.Quantity);
        await EnsureStockAsync(productId, already + quantity, product.Name, cancellationToken);

        var mine = order.Items.FirstOrDefault(i => i.ProductId == productId && i.AddedByUserId == _currentUser.UserId);
        if (mine is null)
        {
            _db.GroupOrderItems.Add(new GroupOrderItem
            {
                GroupOrderId = order.Id,
                ProductId = productId,
                AddedByUserId = _currentUser.UserId,
                Quantity = quantity
            });
        }
        else
        {
            mine.Quantity += quantity;
            mine.UpdatedAtUtc = DateTime.UtcNow;
        }

        order.UpdatedAtUtc = DateTime.UtcNow;
        await _db.SaveChangesAsync(cancellationToken);
        return await BuildDetailAsync(groupId, $"Added to the {product.Store.Name} Group Cart.", cancellationToken);
    }

    public async Task<GroupDetailDto> SetItemQuantityAsync(Guid groupId, Guid itemId, int quantity, CancellationToken cancellationToken = default)
    {
        EnsureCustomer();
        var group = await RequireMemberGroupAsync(groupId, cancellationToken);
        if (group.IsClosed)
            throw new InvalidOperationException("This Group Cart is closed.");

        var item = await _db.GroupOrderItems
            .Include(i => i.GroupOrder).ThenInclude(o => o.Items)
            .Include(i => i.Product)
            .FirstOrDefaultAsync(i => i.Id == itemId && i.GroupOrder.GroupId == groupId, cancellationToken)
            ?? throw new InvalidOperationException("Item not found.");

        if (item.GroupOrder.Status != GroupOrderStatus.Open)
            throw new InvalidOperationException("This store order is being paid for and cannot be changed.");
        if (item.AddedByUserId != _currentUser.UserId && group.HostUserId != _currentUser.UserId)
            throw new InvalidOperationException("You can change items you added. The host can change any item.");

        if (quantity <= 0)
        {
            _db.GroupOrderItems.Remove(item);
            if (item.GroupOrder.Items.Count == 1)
                _db.GroupOrders.Remove(item.GroupOrder);
        }
        else
        {
            var others = item.GroupOrder.Items.Where(i => i.ProductId == item.ProductId && i.Id != item.Id).Sum(i => i.Quantity);
            await EnsureStockAsync(item.ProductId, others + quantity, item.Product.Name, cancellationToken);
            item.Quantity = quantity;
            item.UpdatedAtUtc = DateTime.UtcNow;
        }

        await _db.SaveChangesAsync(cancellationToken);
        return await GetAsync(groupId, cancellationToken);
    }

    public async Task<GroupDetailDto> SetBackupPayerAsync(
        Guid groupId,
        Guid groupOrderId,
        Guid? memberUserId,
        CancellationToken cancellationToken = default)
    {
        var group = await RequireHostAsync(groupId, cancellationToken);
        var order = await _db.GroupOrders.FirstOrDefaultAsync(
            o => o.Id == groupOrderId && o.GroupId == groupId,
            cancellationToken) ?? throw new InvalidOperationException("Store order not found.");

        if (order.Status != GroupOrderStatus.Open)
            throw new InvalidOperationException("The payer can be changed only before payment starts.");
        if (memberUserId == group.HostUserId)
            memberUserId = null;
        if (memberUserId is Guid payer &&
            !await _db.CustomerGroupMembers.AnyAsync(m => m.GroupId == groupId && m.UserId == payer, cancellationToken))
            throw new InvalidOperationException("Choose someone who is in this Group Cart.");

        order.BackupPayerUserId = memberUserId;
        order.UpdatedAtUtc = DateTime.UtcNow;
        await _db.SaveChangesAsync(cancellationToken);

        if (memberUserId is Guid notifyId)
        {
            await NotifyAsync(
                notifyId,
                "You can pay for a Group Cart",
                $"You can pay for the {group.Name} order if needed. Only one person can complete the payment.",
                cancellationToken);
        }

        return await GetAsync(groupId, cancellationToken);
    }

    public async Task<GroupCheckoutCartDto> GetCheckoutCartAsync(Guid groupOrderId, CancellationToken cancellationToken = default)
    {
        EnsureCustomer();
        var order = await _db.GroupOrders
            .Include(o => o.Group)
            .Include(o => o.Store)
            .Include(o => o.Items).ThenInclude(i => i.Product)
            .FirstOrDefaultAsync(o => o.Id == groupOrderId, cancellationToken)
            ?? throw new InvalidOperationException("Store order not found.");

        await RequireMemberGroupAsync(order.GroupId, cancellationToken);
        await ReleaseStaleCheckoutsAsync(order.GroupId, cancellationToken);
        order = await _db.GroupOrders
            .Include(o => o.Group)
            .Include(o => o.Store)
            .Include(o => o.Items).ThenInclude(i => i.Product)
            .FirstAsync(o => o.Id == groupOrderId, cancellationToken);
        if (!CanPay(order, order.Group.HostUserId, _currentUser.UserId))
            throw new InvalidOperationException("Only the host or the chosen payer can check out this order.");
        if (order.Status == GroupOrderStatus.Placed)
            throw new InvalidOperationException("This store order is already placed.");
        if (order.Status == GroupOrderStatus.CheckingOut && order.CheckoutUserId != _currentUser.UserId)
            throw new InvalidOperationException("Someone else is already paying for this order.");

        var lines = await PriceLinesAsync(order, cancellationToken);
        return new GroupCheckoutCartDto(
            order.Id,
            order.GroupId,
            order.Group.Name,
            order.StoreId,
            order.Store.Name,
            lines.Sum(l => (l.DiscountedUnitPrice ?? l.UnitPrice) * l.Quantity),
            lines);
    }

    private async Task<GroupDetailDto> BuildDetailAsync(Guid groupId, string? notice, CancellationToken cancellationToken)
    {
        var userId = _currentUser.UserId;
        var group = await _db.CustomerGroups.AsNoTracking()
            .Include(g => g.Host)
            .Include(g => g.Members).ThenInclude(m => m.User)
            .Include(g => g.Orders).ThenInclude(o => o.Store)
            .Include(g => g.Orders).ThenInclude(o => o.Items).ThenInclude(i => i.Product)
            .Include(g => g.Orders).ThenInclude(o => o.Items).ThenInclude(i => i.AddedBy)
            .FirstOrDefaultAsync(g => g.Id == groupId, cancellationToken)
            ?? throw new InvalidOperationException("Group Cart not found.");

        if (group.Members.All(m => m.UserId != userId))
            throw new UnauthorizedAccessException("Join this Group Cart to open it.");

        var isHost = group.HostUserId == userId;
        var orders = new List<GroupStoreOrderDto>();
        foreach (var order in group.Orders.Where(o => o.Items.Count > 0 || o.Status != GroupOrderStatus.Open))
        {
            var prices = await PriceMapAsync(order.Items.Select(i => i.ProductId).Distinct().ToList(), cancellationToken);
            var backupName = order.BackupPayerUserId is Guid backupId
                ? group.Members.FirstOrDefault(m => m.UserId == backupId)?.User.FullName
                : null;
            var lines = order.Items
                .OrderBy(i => i.Product.Name)
                .Select(i =>
                {
                    prices.TryGetValue(i.ProductId, out var price);
                    return new GroupOrderLineDto(
                        i.Id,
                        i.ProductId,
                        ProductDisplayNameCleaner.ForCustomer(i.Product.DisplayName, i.Product.Name),
                        CustomerItemMarkup.Apply(i.Product.UnitPrice),
                        CustomerItemMarkup.Apply(price),
                        i.Quantity,
                        i.AddedByUserId,
                        FirstName(i.AddedBy.FullName),
                        order.Status == GroupOrderStatus.Open && !group.IsClosed && (isHost || i.AddedByUserId == userId));
                })
                .ToList();

            orders.Add(new GroupStoreOrderDto(
                order.Id,
                order.StoreId,
                order.Store.Name,
                order.Status.ToString(),
                order.BackupPayerUserId,
                backupName is null ? null : FirstName(backupName),
                order.Status != GroupOrderStatus.Placed && CanPay(order, group.HostUserId, userId)
                    && (order.Status == GroupOrderStatus.Open || order.CheckoutUserId == userId),
                isHost && order.Status == GroupOrderStatus.Open && !group.IsClosed,
                lines.Sum(l => (l.DiscountedUnitPrice ?? l.UnitPrice) * l.Quantity),
                lines,
                order.PlacedOrderId));
        }

        return new GroupDetailDto(
            group.Id,
            group.Name,
            group.HostUserId,
            FirstName(group.Host.FullName),
            isHost,
            group.IsClosed,
            group.InviteEnabled,
            isHost ? group.InviteToken : null,
            group.Members
                .OrderByDescending(m => m.UserId == group.HostUserId)
                .ThenBy(m => m.User.FullName)
                .Select(m => new GroupMemberDto(m.UserId, FirstName(m.User.FullName), m.UserId == group.HostUserId))
                .ToList(),
            orders.Where(o => o.Status != nameof(GroupOrderStatus.Placed)).ToList(),
            orders.Where(o => o.Status == nameof(GroupOrderStatus.Placed)).ToList(),
            notice);
    }

    private async Task<List<GroupCheckoutItemDto>> PriceLinesAsync(GroupOrder order, CancellationToken cancellationToken)
    {
        var grouped = order.Items.GroupBy(i => i.ProductId).ToList();
        var prices = await PriceMapAsync(grouped.Select(g => g.Key).ToList(), cancellationToken);
        return grouped.Select(g =>
        {
            var product = g.First().Product;
            prices.TryGetValue(g.Key, out var discounted);
            return new GroupCheckoutItemDto(
                g.Key,
                ProductDisplayNameCleaner.ForCustomer(product.DisplayName, product.Name),
                CustomerItemMarkup.Apply(product.UnitPrice),
                CustomerItemMarkup.Apply(discounted),
                g.Sum(i => i.Quantity),
                product.ImageUrl);
        }).ToList();
    }

    private async Task<Dictionary<Guid, decimal?>> PriceMapAsync(List<Guid> productIds, CancellationToken cancellationToken)
    {
        if (productIds.Count == 0)
            return [];
        var rows = await _db.Inventory.AsNoTracking()
            .Where(i => productIds.Contains(i.ProductId) && i.Quantity > i.ReservedQuantity)
            .Select(i => new { i.ProductId, Price = i.DiscountPercent > 0 ? i.DiscountedUnitPrice : (decimal?)null })
            .ToListAsync(cancellationToken);
        return rows.GroupBy(r => r.ProductId).ToDictionary(g => g.Key, g => g.Min(x => x.Price));
    }

    private async Task EnsureStockAsync(Guid productId, int quantity, string name, CancellationToken cancellationToken)
    {
        var available = await _db.Inventory
            .Where(i => i.ProductId == productId)
            .SumAsync(i => i.Quantity - i.ReservedQuantity, cancellationToken);
        if (available <= 0)
            throw new InvalidOperationException("This item is out of stock.");
        if (available < quantity)
            throw new InvalidOperationException($"Only {available} of {name} available.");
    }

    private async Task ReleaseStaleCheckoutsAsync(Guid groupId, CancellationToken cancellationToken)
    {
        var checking = await _db.GroupOrders
            .Where(o => o.GroupId == groupId && o.Status == GroupOrderStatus.CheckingOut)
            .ToListAsync(cancellationToken);
        var changed = false;
        foreach (var order in checking)
        {
            if (order.CheckoutOrderId is not Guid orderId)
            {
                // PlaceOrder claims the lock before the unpaid order row exists.
                // Reopening immediately would let the other payer start a second payment.
                var touched = order.UpdatedAtUtc ?? order.CreatedAtUtc;
                if (touched > DateTime.UtcNow.AddMinutes(-20))
                    continue;
                Reopen(order);
                changed = true;
                continue;
            }

            var placed = await _db.Orders.AsNoTracking().FirstOrDefaultAsync(o => o.Id == orderId, cancellationToken);
            if (placed is null || placed.Status == OrderStatus.Cancelled)
            {
                Reopen(order);
                changed = true;
            }
            else if (placed.PaymentStatus != PaymentStatus.Pending && placed.PaymentStatus != PaymentStatus.Failed)
            {
                order.Status = GroupOrderStatus.Placed;
                order.PlacedOrderId = placed.Id;
                order.ConcurrencyStamp = Guid.NewGuid();
                changed = true;
            }
        }

        if (changed)
            await _db.SaveChangesAsync(cancellationToken);
    }

    private static void Reopen(GroupOrder order)
    {
        order.Status = GroupOrderStatus.Open;
        order.CheckoutUserId = null;
        order.CheckoutOrderId = null;
        order.ConcurrencyStamp = Guid.NewGuid();
    }

    private async Task<CustomerGroup> RequireHostAsync(Guid groupId, CancellationToken cancellationToken)
    {
        EnsureCustomer();
        var group = await _db.CustomerGroups.FirstOrDefaultAsync(g => g.Id == groupId, cancellationToken)
            ?? throw new InvalidOperationException("Group Cart not found.");
        if (group.HostUserId != _currentUser.UserId)
            throw new UnauthorizedAccessException("Only the host can do that.");
        return group;
    }

    private async Task<CustomerGroup> RequireMemberGroupAsync(Guid groupId, CancellationToken cancellationToken)
    {
        EnsureCustomer();
        var group = await _db.CustomerGroups.FirstOrDefaultAsync(g => g.Id == groupId, cancellationToken)
            ?? throw new InvalidOperationException("Group Cart not found.");
        var member = await _db.CustomerGroupMembers.AnyAsync(
            m => m.GroupId == groupId && m.UserId == _currentUser.UserId,
            cancellationToken);
        if (!member)
            throw new UnauthorizedAccessException("Join this Group Cart to open it.");
        return group;
    }

    private async Task<CustomerGroup?> FindByTokenAsync(string token, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(token))
            return null;
        return await _db.CustomerGroups.AsNoTracking()
            .Include(g => g.Host)
            .Include(g => g.Members)
            .FirstOrDefaultAsync(g => g.InviteToken == token.Trim(), cancellationToken);
    }

    private async Task NotifyAsync(Guid userId, string title, string message, CancellationToken cancellationToken)
    {
        try
        {
            await _push.NotifyCustomerAsync(userId, title, message, cancellationToken);
        }
        catch
        {
            // Group changes should succeed even if a notification fails.
        }
    }

    private void EnsureCustomer()
    {
        if (_currentUser.Role != UserRole.Customer)
            throw new UnauthorizedAccessException("Customer access required.");
    }

    private static bool CanPay(GroupOrder order, Guid hostUserId, Guid userId) =>
        userId == hostUserId || order.BackupPayerUserId == userId;

    private static string CleanName(string name)
    {
        var clean = (name ?? string.Empty).Trim();
        if (clean.Length < 2)
            throw new InvalidOperationException("Enter a Group Cart name.");
        return clean.Length <= 60 ? clean : clean[..60];
    }

    private static string FirstName(string? fullName)
    {
        var clean = (fullName ?? string.Empty).Trim();
        if (clean.Length == 0)
            return "Member";
        var space = clean.IndexOf(' ');
        return space < 0 ? clean : clean[..space];
    }

    private static string NewToken() => Convert.ToHexString(RandomNumberGenerator.GetBytes(24)).ToLowerInvariant();
}
