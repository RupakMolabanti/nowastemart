using System.Text.Json;
using Supermarket.Application.Billing.Interfaces;

namespace Supermarket.Api.Middleware;

/// <summary>
/// Blocks owner store-scoped API calls when the store subscription is not active.
/// Billing, auth, stores list, and profile remain reachable.
/// </summary>
public sealed class StoreSubscriptionGateMiddleware
{
    private static readonly PathString[] AlwaysAllowedPrefixes =
    [
        new("/api/auth"),
        new("/api/billing"),
        new("/api/payments"),
        new("/api/public"),
        new("/api/profile"),
        new("/hangfire"),
        new("/swagger"),
        new("/health"),
    ];

    private readonly RequestDelegate _next;

    public StoreSubscriptionGateMiddleware(RequestDelegate next) => _next = next;

    public async Task InvokeAsync(HttpContext context, IOwnerBillingService billing)
    {
        var path = context.Request.Path;

        if (HttpMethods.IsOptions(context.Request.Method)
            || AlwaysAllowedPrefixes.Any(p => path.StartsWithSegments(p)))
        {
            await _next(context);
            return;
        }

        // Allow listing / creating stores without a paid subscription.
        if (path.StartsWithSegments("/api/stores")
            && (HttpMethods.IsGet(context.Request.Method) || HttpMethods.IsPost(context.Request.Method))
            && path.Value is "/api/stores" or "/api/Stores")
        {
            await _next(context);
            return;
        }

        var user = context.User;
        if (user?.Identity?.IsAuthenticated != true)
        {
            await _next(context);
            return;
        }

        var isOwner = user.IsInRole("Owner");
        var isAdmin = user.IsInRole("Admin");
        if (!isOwner || isAdmin)
        {
            // Admins bypass; customers and anonymous already handled.
            await _next(context);
            return;
        }

        if (!TryResolveStoreId(context, out var storeId))
        {
            await _next(context);
            return;
        }

        var entitled = await billing.IsStoreEntitledAsync(storeId, context.RequestAborted);
        if (entitled)
        {
            await _next(context);
            return;
        }

        context.Response.StatusCode = StatusCodes.Status402PaymentRequired;
        context.Response.ContentType = "application/json";
        await context.Response.WriteAsync(
            JsonSerializer.Serialize(new
            {
                code = "subscription_required",
                message = "This store needs an active NoWasteMart Manager subscription (A$35/month).",
                storeId,
            }),
            context.RequestAborted);
    }

    private static bool TryResolveStoreId(HttpContext context, out Guid storeId)
    {
        storeId = Guid.Empty;
        if (context.Request.Query.TryGetValue("storeId", out var q)
            && Guid.TryParse(q.FirstOrDefault(), out storeId))
            return true;

        var path = context.Request.Path.Value ?? "";
        // /api/analytics/stores/{id}/...  or /api/stores/{id}/...
        var parts = path.Split('/', StringSplitOptions.RemoveEmptyEntries);
        for (var i = 0; i < parts.Length - 1; i++)
        {
            if (parts[i].Equals("stores", StringComparison.OrdinalIgnoreCase)
                && Guid.TryParse(parts[i + 1], out storeId))
                return true;
        }

        return false;
    }
}