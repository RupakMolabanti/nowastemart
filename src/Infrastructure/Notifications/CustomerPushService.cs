using System.Net.Http.Json;
using System.Text.Json;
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
        CancellationToken cancellationToken = default,
        NotificationType type = NotificationType.OrderUpdate,
        string? channelId = null)
    {
        _db.Notifications.Add(new Notification
        {
            UserId = customerId,
            Title = title,
            Message = message,
            Type = type,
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
                sound = "default",
                priority = "high",
                channelId = string.IsNullOrWhiteSpace(channelId) ? "orders" : channelId.Trim()
            }).ToList();

            using var response = await client.PostAsJsonAsync(ExpoPushUri, payload, cancellationToken);
            var body = await response.Content.ReadAsStringAsync(cancellationToken);
            if (!response.IsSuccessStatusCode)
            {
                _logger.LogWarning("Expo push failed ({Status}): {Body}", (int)response.StatusCode, body);
                return;
            }

            await DropUnregisteredTokensAsync(tokens, body, cancellationToken);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Expo push send failed for customer {CustomerId}", customerId);
        }
    }

    private async Task DropUnregisteredTokensAsync(
        IReadOnlyList<string> tokens,
        string body,
        CancellationToken cancellationToken)
    {
        ExpoPushEnvelope? envelope;
        try
        {
            envelope = JsonSerializer.Deserialize<ExpoPushEnvelope>(body, JsonOptions);
        }
        catch
        {
            return;
        }

        var tickets = envelope?.Data;
        if (tickets is null || tickets.Count == 0)
            return;

        var dead = new List<string>();
        for (var i = 0; i < tokens.Count && i < tickets.Count; i++)
        {
            var ticket = tickets[i];
            var error = ticket.Details?.Error;
            if (!string.Equals(ticket.Status, "ok", StringComparison.OrdinalIgnoreCase))
            {
                _logger.LogWarning(
                    "Expo push ticket error for token ending …{TokenSuffix}: status={Status} error={Error}",
                    tokens[i].Length > 12 ? tokens[i][^12..] : tokens[i],
                    ticket.Status,
                    error ?? "(none)");
            }
            if (string.Equals(error, "DeviceNotRegistered", StringComparison.OrdinalIgnoreCase))
                dead.Add(tokens[i]);
        }

        if (dead.Count == 0)
            return;

        var rows = await _db.CustomerDeviceTokens
            .Where(t => dead.Contains(t.ExpoPushToken))
            .ToListAsync(cancellationToken);
        if (rows.Count == 0)
            return;

        _db.CustomerDeviceTokens.RemoveRange(rows);
        await _db.SaveChangesAsync(cancellationToken);
    }

    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNameCaseInsensitive = true
    };

    private sealed class ExpoPushEnvelope
    {
        public List<ExpoPushTicket>? Data { get; set; }
    }

    private sealed class ExpoPushTicket
    {
        public string? Status { get; set; }
        public ExpoPushTicketDetails? Details { get; set; }
    }

    private sealed class ExpoPushTicketDetails
    {
        public string? Error { get; set; }
    }
}
