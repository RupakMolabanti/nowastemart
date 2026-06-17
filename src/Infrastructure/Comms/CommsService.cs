using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Application.Comms.Interfaces;
using Supermarket.Application.Comms.Models;
using Supermarket.Domain.Entities;
using Supermarket.Domain.Enums;

namespace Supermarket.Infrastructure.Comms;

public sealed class CommsService : ICommsService
{
    private readonly IApplicationDbContext _db;
    private readonly IEmailSender _emailSender;
    private readonly ILogger<CommsService> _logger;

    public CommsService(IApplicationDbContext db, IEmailSender emailSender, ILogger<CommsService> logger)
    {
        _db = db;
        _emailSender = emailSender;
        _logger = logger;
    }

    public async Task<(int EmailSent, int WhatsAppSent)> BroadcastSaleAsync(SaleBroadcastRequest request, CancellationToken cancellationToken = default)
    {
        var store = await _db.Stores.FirstOrDefaultAsync(s => s.Id == request.StoreId, cancellationToken)
            ?? throw new InvalidOperationException("Store not found.");

        var customers = await _db.Users
            .Where(u => u.Role == UserRole.Customer && u.IsActive)
            .ToListAsync(cancellationToken);

        var emailSent = 0;
        if (request.SendEmail)
        {
            foreach (var customer in customers.Where(c => !string.IsNullOrWhiteSpace(c.Email)))
            {
                try
                {
                    var ok = await _emailSender.SendAsync(customer.Email, $"{store.Name} Sale Alert", request.Message, cancellationToken);
                    if (ok) emailSent++;
                }
                catch (Exception ex)
                {
                    _logger.LogWarning(ex, "Email send failed for {Email}", customer.Email);
                }
            }
        }

        var waSent = 0; // intentionally on hold

        var notifications = customers.Select(c => new Notification
        {
            UserId = c.Id,
            Title = $"{store.Name} Sale Alert",
            Message = request.Message,
            Type = NotificationType.SalesCampaign,
            IsRead = false
        }).ToList();

        _db.Notifications.AddRange(notifications);
        await _db.SaveChangesAsync(cancellationToken);

        return (emailSent, waSent);
    }
}