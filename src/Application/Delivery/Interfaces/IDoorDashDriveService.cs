using Supermarket.Domain.Entities;

namespace Supermarket.Application.Delivery.Interfaces;

public sealed record DoorDashDropoffHint(
    string? Line1,
    string? Line2,
    string? City,
    string? PostalCode,
    string? Phone,
    double? Latitude,
    double? Longitude);

public sealed record DoorDashQuoteResult(
    string ExternalDeliveryId,
    decimal FeeAud,
    string? TrackingUrl,
    string? SupportReference,
    DateTime? DropoffEtaUtc);

public interface IDoorDashDriveService
{
    bool IsConfigured { get; }

    Task<DoorDashQuoteResult> QuoteAsync(
        Store store,
        string externalDeliveryId,
        DoorDashDropoffHint dropoff,
        decimal orderValueAud,
        string? dropoffGivenName,
        string? dropoffInstructions,
        bool contactless,
        CancellationToken cancellationToken = default);

    Task<DoorDashQuoteResult> BookAsync(
        Order order,
        Store store,
        User customer,
        CancellationToken cancellationToken = default);

    Task CancelAsync(Order order, CancellationToken cancellationToken = default);

    bool IsWebhookAuthorized(string? authorizationHeader);

    Task ApplyWebhookAsync(string json, CancellationToken cancellationToken = default);
}
