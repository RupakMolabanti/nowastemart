using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Supermarket.Application.Auth.Interfaces;
using Supermarket.Application.Comms.Interfaces;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Application.Enquiries.Interfaces;
using Supermarket.Application.Enquiries.Models;
using Supermarket.Application.Notifications.Interfaces;
using Supermarket.Domain.Entities;
using Supermarket.Domain.Enums;

namespace Supermarket.Infrastructure.Enquiries;

public sealed class StoreEnquiryService : IStoreEnquiryService
{
    private readonly IApplicationDbContext _db;
    private readonly ICurrentUser _currentUser;
    private readonly IStoreScopeService _storeScope;
    private readonly IEmailSender _emailSender;
    private readonly ICustomerPushService _customerPush;
    private readonly ILogger<StoreEnquiryService> _logger;

    public StoreEnquiryService(
        IApplicationDbContext db,
        ICurrentUser currentUser,
        IStoreScopeService storeScope,
        IEmailSender emailSender,
        ICustomerPushService customerPush,
        ILogger<StoreEnquiryService> logger)
    {
        _db = db;
        _currentUser = currentUser;
        _storeScope = storeScope;
        _emailSender = emailSender;
        _customerPush = customerPush;
        _logger = logger;
    }

    public async Task<StoreEnquiryDto> CreateAsync(
        CreateEnquiryRequest request,
        CancellationToken cancellationToken = default)
    {
        EnsureCustomer();

        var subject = (request.Subject ?? string.Empty).Trim();
        var message = (request.Message ?? string.Empty).Trim();
        if (string.IsNullOrWhiteSpace(subject))
            throw new InvalidOperationException("Subject is required.");
        if (subject.Length > 160)
            throw new InvalidOperationException("Subject must be 160 characters or fewer.");
        if (string.IsNullOrWhiteSpace(message))
            throw new InvalidOperationException("Message is required.");
        if (message.Length > 2000)
            throw new InvalidOperationException("Message must be 2000 characters or fewer.");

        var store = await _db.Stores.AsNoTracking()
            .FirstOrDefaultAsync(s => s.Id == request.StoreId && s.IsActive, cancellationToken)
            ?? throw new InvalidOperationException("Store not found.");

        var customer = await _db.Users.AsNoTracking()
            .FirstOrDefaultAsync(u => u.Id == _currentUser.UserId && u.IsActive, cancellationToken)
            ?? throw new InvalidOperationException("Customer not found.");

        var entity = new StoreEnquiry
        {
            CustomerId = customer.Id,
            StoreId = store.Id,
            Subject = subject,
            Message = message,
            Status = EnquiryStatus.Open
        };

        _db.StoreEnquiries.Add(entity);

        _db.Notifications.Add(new Notification
        {
            UserId = store.OwnerId,
            Title = $"Enquiry — {store.Name}",
            Message = $"{customer.FullName}: {subject}\n\n{message}",
            Type = NotificationType.CustomerEnquiry,
            IsRead = false,
            CreatedAtUtc = DateTime.UtcNow
        });

        await _db.SaveChangesAsync(cancellationToken);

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
                    $"Customer enquiry — {store.Name}",
                    $"{customer.FullName} ({customer.Email}) asked:\n\n{subject}\n\n{message}",
                    cancellationToken);
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Enquiry email failed for store {StoreId}", store.Id);
            }
        }

        return await MapAsync(entity.Id, cancellationToken)
            ?? throw new InvalidOperationException("Enquiry could not be loaded.");
    }

    public async Task<IReadOnlyList<StoreEnquiryDto>> ListMineAsync(CancellationToken cancellationToken = default)
    {
        EnsureCustomer();
        var ids = await _db.StoreEnquiries.AsNoTracking()
            .Where(e => e.CustomerId == _currentUser.UserId)
            .OrderByDescending(e => e.CreatedAtUtc)
            .Select(e => e.Id)
            .Take(100)
            .ToListAsync(cancellationToken);

        var list = new List<StoreEnquiryDto>();
        foreach (var id in ids)
        {
            var dto = await MapAsync(id, cancellationToken);
            if (dto is not null) list.Add(dto);
        }
        return list;
    }

    public async Task<StoreEnquiryDto> GetMineAsync(Guid enquiryId, CancellationToken cancellationToken = default)
    {
        EnsureCustomer();
        var dto = await MapAsync(enquiryId, cancellationToken)
            ?? throw new InvalidOperationException("Enquiry not found.");
        if (dto.CustomerId != _currentUser.UserId)
            throw new UnauthorizedAccessException("Not your enquiry.");
        return dto;
    }

    public async Task<IReadOnlyList<StoreEnquiryDto>> ListForStoreAsync(
        Guid storeId,
        EnquiryStatus? status = null,
        CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);

        var query = _db.StoreEnquiries.AsNoTracking().Where(e => e.StoreId == storeId);
        if (status.HasValue)
            query = query.Where(e => e.Status == status.Value);

        var ids = await query
            .OrderByDescending(e => e.CreatedAtUtc)
            .Select(e => e.Id)
            .Take(100)
            .ToListAsync(cancellationToken);

        var list = new List<StoreEnquiryDto>();
        foreach (var id in ids)
        {
            var dto = await MapAsync(id, cancellationToken);
            if (dto is not null) list.Add(dto);
        }
        return list;
    }

    public async Task<StoreEnquiryDto> ReplyAsync(
        Guid enquiryId,
        ReplyEnquiryRequest request,
        CancellationToken cancellationToken = default)
    {
        var enquiry = await _db.StoreEnquiries
            .Include(e => e.Store)
            .FirstOrDefaultAsync(e => e.Id == enquiryId, cancellationToken)
            ?? throw new InvalidOperationException("Enquiry not found.");

        await _storeScope.EnsureCanAccessStoreAsync(enquiry.StoreId, cancellationToken);

        var reply = (request.Reply ?? string.Empty).Trim();
        if (string.IsNullOrWhiteSpace(reply))
            throw new InvalidOperationException("Reply is required.");
        if (reply.Length > 2000)
            throw new InvalidOperationException("Reply must be 2000 characters or fewer.");

        enquiry.OwnerReply = reply;
        enquiry.RepliedAtUtc = DateTime.UtcNow;
        enquiry.Status = request.Close ? EnquiryStatus.Closed : EnquiryStatus.Answered;
        if (request.Close)
            enquiry.ClosedAtUtc = DateTime.UtcNow;
        enquiry.UpdatedAtUtc = DateTime.UtcNow;

        await _db.SaveChangesAsync(cancellationToken);

        try
        {
            await _customerPush.NotifyCustomerAsync(
                enquiry.CustomerId,
                "Store replied",
                $"{enquiry.Store.Name} replied to “{enquiry.Subject}”.",
                cancellationToken);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Customer enquiry reply notify failed for {EnquiryId}", enquiryId);
        }

        return await MapAsync(enquiryId, cancellationToken)
            ?? throw new InvalidOperationException("Enquiry could not be loaded.");
    }

    public async Task<StoreEnquiryDto> CloseAsync(Guid enquiryId, CancellationToken cancellationToken = default)
    {
        var enquiry = await _db.StoreEnquiries
            .FirstOrDefaultAsync(e => e.Id == enquiryId, cancellationToken)
            ?? throw new InvalidOperationException("Enquiry not found.");

        await _storeScope.EnsureCanAccessStoreAsync(enquiry.StoreId, cancellationToken);

        enquiry.Status = EnquiryStatus.Closed;
        enquiry.ClosedAtUtc = DateTime.UtcNow;
        enquiry.UpdatedAtUtc = DateTime.UtcNow;
        await _db.SaveChangesAsync(cancellationToken);

        return await MapAsync(enquiryId, cancellationToken)
            ?? throw new InvalidOperationException("Enquiry could not be loaded.");
    }

    private async Task<StoreEnquiryDto?> MapAsync(Guid enquiryId, CancellationToken cancellationToken)
    {
        return await _db.StoreEnquiries.AsNoTracking()
            .Where(e => e.Id == enquiryId)
            .Select(e => new StoreEnquiryDto(
                e.Id,
                e.StoreId,
                e.Store.Name,
                e.CustomerId,
                e.Customer.FullName,
                e.Customer.Email,
                e.Subject,
                e.Message,
                e.Status,
                e.OwnerReply,
                e.CreatedAtUtc,
                e.RepliedAtUtc,
                e.ClosedAtUtc))
            .FirstOrDefaultAsync(cancellationToken);
    }

    private void EnsureCustomer()
    {
        if (_currentUser.Role != UserRole.Customer)
            throw new UnauthorizedAccessException("Customer access required.");
    }
}
