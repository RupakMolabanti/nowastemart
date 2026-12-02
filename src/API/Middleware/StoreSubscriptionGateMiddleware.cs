using System.Text.Json;
using Supermarket.Application.Billing.Interfaces;
using Supermarket.Domain.Enums;

namespace Supermarket.Api.Middleware;

/// <summary>
/// Blocks owner store-scoped API calls when the store lacks the required plan.
/// Presence unlocks catalog/orders/enquiries; Full Manager unlocks analytics and ops tools.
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
        new("/api/health"),
        new("/api/warmup"),
    ];

    /// <summary>Paths that require Full Manager (not just Presence).</summary>
    private static readonly PathString[] FullManagerPrefixes =
    [
        new("/api/analytics"),
        new("/api/posters"),
        new("/api/integrations/woocommerce"),
        new("/api/owner-tasks"),
        new("/api/pos"),
        new("/api/comms"),
    ];

    private static readonly string[] FullManagerInventorySegments =
    [
        "/api/inventory/invoice",
        "/api/inventory/slow-moving",
        "/api/inventory/schedule-expiry-alerts",
        "/api/inventory/run-owner-inventory-alerts",
        "/api/inventory/schedule-slow-moving-alerts",
        "/api/inventory/run-slow-moving-alerts",
        "/api/inventory/mark-damaged",
        "/api/inventory/apply-discounts",
        "/api/inventory/override-discount",
    ];

    private static readonly string[] FullManagerProductSegments =
    [
        "/barcode-catalog-import",
        "/backfill-images",
        "/merge-duplicates",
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
            await _next(context);
            return;
        }

        if (!TryResolveStoreId(context, out var storeId))
        {
            await _next(context);
            return;
        }

        var required = ResolveRequiredPlan(path);
        var current = await billing.GetStorePlanAsync(storeId, context.RequestAborted);
        if (current >= required)
        {
            await _next(context);
            return;
        }

        context.Response.StatusCode = StatusCodes.Status402PaymentRequired;
        context.Response.ContentType = "application/json";
        var message = required == StorePlan.FullManager
            ? "This feature needs Full Manager (A$35/month). Upgrade on the Billing page."
            : "This store needs an active Presence or Full Manager subscription.";
        await context.Response.WriteAsync(
            JsonSerializer.Serialize(new
            {
                code = "subscription_required",
                message,
                storeId,
                requiredPlan = required.ToString(),
                currentPlan = current.ToString(),
            }),
            context.RequestAborted);
    }

    internal static StorePlan ResolveRequiredPlan(PathString path)
    {
        var value = path.Value ?? "";

        if (FullManagerPrefixes.Any(p => path.StartsWithSegments(p)))
            return StorePlan.FullManager;

        foreach (var segment in FullManagerInventorySegments)
        {
            if (value.Contains(segment, StringComparison.OrdinalIgnoreCase))
                return StorePlan.FullManager;
        }

        if (value.Contains("/api/products", StringComparison.OrdinalIgnoreCase)
            && FullManagerProductSegments.Any(s => value.Contains(s, StringComparison.OrdinalIgnoreCase)))
            return StorePlan.FullManager;

        return StorePlan.Presence;
    }

    private static bool TryResolveStoreId(HttpContext context, out Guid storeId)
    {
        storeId = Guid.Empty;
        if (context.Request.Query.TryGetValue("storeId", out var q)
            && Guid.TryParse(q.FirstOrDefault(), out storeId))
            return true;

        var path = context.Request.Path.Value ?? "";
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
