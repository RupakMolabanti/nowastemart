using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace Supermarket.Infrastructure.Delivery;

public sealed class DoorDashDriveClient
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.SnakeCaseLower,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
        PropertyNameCaseInsensitive = true
    };

    private readonly HttpClient _http;
    private readonly DoorDashOptions _options;
    private readonly ILogger<DoorDashDriveClient> _logger;

    public DoorDashDriveClient(
        HttpClient http,
        IOptions<DoorDashOptions> options,
        ILogger<DoorDashDriveClient> logger)
    {
        _http = http;
        _options = options.Value;
        _logger = logger;
    }

    public Task<DoorDashApiDelivery> CreateQuoteAsync(object body, CancellationToken cancellationToken) =>
        SendAsync(HttpMethod.Post, "/drive/v2/quotes", body, cancellationToken);

    public Task<DoorDashApiDelivery> AcceptQuoteAsync(string externalDeliveryId, object? body, CancellationToken cancellationToken) =>
        SendAsync(HttpMethod.Post, $"/drive/v2/quotes/{Uri.EscapeDataString(externalDeliveryId)}/accept", body, cancellationToken);

    public Task<DoorDashApiDelivery> CancelAsync(string externalDeliveryId, CancellationToken cancellationToken) =>
        SendAsync(HttpMethod.Put, $"/drive/v2/deliveries/{Uri.EscapeDataString(externalDeliveryId)}/cancel", new { }, cancellationToken);

    public Task<DoorDashApiDelivery> GetAsync(string externalDeliveryId, CancellationToken cancellationToken) =>
        SendAsync(HttpMethod.Get, $"/drive/v2/deliveries/{Uri.EscapeDataString(externalDeliveryId)}", null, cancellationToken);

    public async Task EnsureBusinessAndStoreAsync(
        string businessId,
        string businessName,
        string storeId,
        string storeName,
        string storePhone,
        string storeAddress,
        CancellationToken cancellationToken)
    {
        await SendAllowConflictAsync(
            HttpMethod.Post,
            "/developer/v1/businesses",
            new
            {
                external_business_id = businessId,
                name = businessName,
                description = "InfiCart marketplace merchant",
                activation_status = "active"
            },
            cancellationToken);

        await SendAllowConflictAsync(
            HttpMethod.Post,
            $"/developer/v1/businesses/{Uri.EscapeDataString(businessId)}/stores",
            new
            {
                external_store_id = storeId,
                name = storeName,
                phone_number = storePhone,
                address = storeAddress
            },
            cancellationToken);
    }

    private async Task SendAllowConflictAsync(
        HttpMethod method,
        string path,
        object body,
        CancellationToken cancellationToken)
    {
        using var response = await SendRawAsync(method, path, body, cancellationToken);
        if (response.IsSuccessStatusCode || (int)response.StatusCode is 409 or 400)
            return;

        var text = await response.Content.ReadAsStringAsync(cancellationToken);
        _logger.LogWarning("DoorDash {Path} failed ({Status}): {Body}", path, (int)response.StatusCode, text);
    }

    private async Task<DoorDashApiDelivery> SendAsync(
        HttpMethod method,
        string path,
        object? body,
        CancellationToken cancellationToken)
    {
        using var response = await SendRawAsync(method, path, body, cancellationToken);
        var text = await response.Content.ReadAsStringAsync(cancellationToken);
        if (!response.IsSuccessStatusCode)
        {
            _logger.LogWarning("DoorDash {Path} failed ({Status}): {Body}", path, (int)response.StatusCode, text);
            throw new InvalidOperationException(ReadDoorDashError(text, (int)response.StatusCode));
        }

        var parsed = JsonSerializer.Deserialize<DoorDashApiDelivery>(text, JsonOptions);
        return parsed ?? throw new InvalidOperationException("DoorDash returned an empty delivery response.");
    }

    private async Task<HttpResponseMessage> SendRawAsync(
        HttpMethod method,
        string path,
        object? body,
        CancellationToken cancellationToken)
    {
        var token = DoorDashJwt.Create(
            _options.DeveloperId,
            _options.KeyId,
            _options.SigningSecret,
            DateTime.UtcNow);

        using var request = new HttpRequestMessage(method, path);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        if (body is not null)
        {
            request.Content = new StringContent(
                JsonSerializer.Serialize(body, JsonOptions),
                Encoding.UTF8,
                "application/json");
        }

        return await _http.SendAsync(request, cancellationToken);
    }

    private static string ReadDoorDashError(string body, int status)
    {
        try
        {
            using var doc = JsonDocument.Parse(string.IsNullOrWhiteSpace(body) ? "{}" : body);
            if (doc.RootElement.TryGetProperty("field_errors", out var fields) && fields.ValueKind == JsonValueKind.Array)
            {
                var first = fields.EnumerateArray().FirstOrDefault();
                if (first.ValueKind == JsonValueKind.Object &&
                    first.TryGetProperty("error", out var error) &&
                    error.ValueKind == JsonValueKind.String &&
                    !string.IsNullOrWhiteSpace(error.GetString()))
                    return error.GetString()!;
            }

            if (doc.RootElement.TryGetProperty("message", out var message) && message.ValueKind == JsonValueKind.String)
                return message.GetString() ?? $"DoorDash request failed ({status}).";
        }
        catch (JsonException)
        {
            // Fall through to the generic message.
        }

        return $"DoorDash could not complete this delivery request ({status}).";
    }
}

public sealed class DoorDashApiDelivery
{
    public string? ExternalDeliveryId { get; set; }
    public string? DeliveryStatus { get; set; }
    public int? Fee { get; set; }
    public string? TrackingUrl { get; set; }
    public string? SupportReference { get; set; }
    public string? DropoffTimeEstimated { get; set; }
}
