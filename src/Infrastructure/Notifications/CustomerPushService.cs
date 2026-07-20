using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Application.Notifications.Interfaces;
using Supermarket.Domain.Entities;
using Supermarket.Domain.Enums;

namespace Supermarket.Infrastructure.Notifications;

public sealed class CustomerPushService : ICustomerPushService
{
    private static readonly Uri ExpoPushUri = new("https://exp.host/--/api/v2/push/send");

    private readonly IApplicationDbContext _db;
    private readonly ICurrentUser _currentUser;
    private readonly IHttpClientFactory _httpClientFactory;
    private readonly ILogger<CustomerPushService> _logger;

    public CustomerPushService(
        IApplicationDbContext db,
        ICurrentUser currentUser,
        IHttpClientFactory httpClientFactory,
        ILogger<CustomerPushService> logger)
    {
        _db = db;
        _currentUser = currentUser;
        _httpClientFactory = httpClientFactory;
        _logger = logger;
    }

    public async Task RegisterTokenAsync(
        string expoPushToken,
        string? platform,
        CancellationToken cancellationToken = default)
    {
        if (_currentUser.Role != UserRole.Customer)
            throw new UnauthorizedAccessException("Customer access required.");

        var token = (expoPushToken ?? string.Empty).Trim();
        if (string.IsNullOrWhiteSpace(token) ||
            !(token.StartsWith("ExponentPushToken[", StringComparison.Ordinal) ||
              token.StartsWith("ExpoPushToken[", StringComparison.Ordinal)))
        {
            throw new InvalidOperationException("Invalid Expo push token.");
        }

        var existing = await _db.CustomerDeviceTokens
            .FirstOrDefaultAsync(t => t.ExpoPushToken == token, cancellationToken);

        if (existing is not null)
        {
            existing.CustomerId = _currentUser.UserId;
            existing.Platform = string.IsNullOrWhiteSpace(platform) ? existing.Platform : platform.Trim();
            existing.LastSeenAtUtc = DateTime.UtcNow;
            existing.UpdatedAtUtc = DateTime.UtcNow;
        }
        else
        {
            _db.CustomerDeviceTokens.Add(new CustomerDeviceToken
            {
                CustomerId = _currentUser.UserId,
                ExpoPushToken = token,
                Platform = string.IsNullOrWhiteSpace(platform) ? null : platform.Trim(),
                LastSeenAtUtc = DateTime.UtcNow
            });
        }

        await _db.SaveChangesAsync(cancellationToken);
    }

    public async Task NotifyCustomerAsync(
        Guid customerId,
        string title,
        string message,
        CancellationToken cancellationToken = default)
    {
        _db.Notifications.Add(new Notification
        {
            UserId = customerId,
            Title = title,
            Message = message,
            Type = NotificationType.OrderUpdate,
            IsRead = false,
            CreatedAtUtc = DateTime.UtcNow
        });
        await _db.SaveChangesAsync(cancellationToken);

        var tokens = await _db.CustomerDeviceTokens.AsNoTracking()
            .Where(t => t.CustomerId == customerId)
            .Select(t => t.ExpoPushToken)
            .Distinct()
            .ToListAsync(cancellationToken);

        if (tokens.Count == 0)
            return;

        try
        {
            var client = _httpClientFactory.CreateClient("expo-push");
            var payload = tokens.Select(to => new
            {
                to,
                title,
                body = message,
                sound = "default"
            }).ToList();

            using var response = await client.PostAsJsonAsync(ExpoPushUri, payload, cancellationToken);
            if (!response.IsSuccessStatusCode)
            {
                var body = await response.Content.ReadAsStringAsync(cancellationToken);
                _logger.LogWarning("Expo push failed ({Status}): {Body}", (int)response.StatusCode, body);
            }
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Expo push send failed for customer {CustomerId}", customerId);
        }
    }
}
