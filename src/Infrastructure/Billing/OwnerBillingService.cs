using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Stripe;
using Stripe.Checkout;
using Supermarket.Application.Auth.Interfaces;
using Supermarket.Application.Billing.Interfaces;
using Supermarket.Application.Billing.Models;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Domain.Entities;
using Supermarket.Domain.Enums;
using Supermarket.Infrastructure.Payments;

namespace Supermarket.Infrastructure.Billing;

public sealed class OwnerBillingService : IOwnerBillingService
{
    private readonly IApplicationDbContext _db;
    private readonly IStoreScopeService _storeScope;
    private readonly ICurrentUser _currentUser;
    private readonly StripeOptions _options;
    private readonly ILogger<OwnerBillingService> _logger;

    public OwnerBillingService(
        IApplicationDbContext db,
        IStoreScopeService storeScope,
        ICurrentUser currentUser,
        IOptions<StripeOptions> options,
        ILogger<OwnerBillingService> logger)
    {
        _db = db;
        _storeScope = storeScope;
        _currentUser = currentUser;
        _options = options.Value;
        _logger = logger;
    }

    public async Task<StoreBillingStatusDto> GetStatusAsync(Guid storeId, CancellationToken cancellationToken = default)
    {
        await EnsureCanAccessStoreAsync(storeId, cancellationToken);
        var store = await _db.Stores.AsNoTracking()
            .Include(s => s.Owner)
            .FirstOrDefaultAsync(s => s.Id == storeId, cancellationToken)
            ?? throw new InvalidOperationException("Store not found.");

        var exempt = IsOwnerBillingExempt(store.Owner);
        if (exempt)
        {
            return new StoreBillingStatusDto(
                store.Id,
                store.Name,
                "Exempt",
                IsEntitled: true,
                CurrentPeriodEndUtc: null,
                _options.ManagerPriceAud,
                string.IsNullOrWhiteSpace(_options.ManagerPriceId) ? null : _options.ManagerPriceId,
                IsBillingExempt: true);
        }

        var sub = await _db.StoreSubscriptions.AsNoTracking()
            .FirstOrDefaultAsync(s => s.StoreId == storeId, cancellationToken);

        var status = sub?.Status ?? StoreSubscriptionStatus.Inactive;
        return new StoreBillingStatusDto(
            store.Id,
            store.Name,
            status.ToString(),
            StoreSubscription.IsEntitled(status),
            sub?.CurrentPeriodEndUtc,
            _options.ManagerPriceAud,
            string.IsNullOrWhiteSpace(_options.ManagerPriceId) ? null : _options.ManagerPriceId,
            IsBillingExempt: false);
    }

    public async Task<bool> IsStoreEntitledAsync(Guid storeId, CancellationToken cancellationToken = default)
    {
        var owner = await _db.Stores.AsNoTracking()
            .Where(s => s.Id == storeId)
            .Select(s => new { s.Owner.BillingExempt, s.Owner.Email })
            .FirstOrDefaultAsync(cancellationToken);

        if (owner is null)
            return false;

        if (owner.BillingExempt || IsEmailBillingExempt(owner.Email))
            return true;

        var status = await _db.StoreSubscriptions.AsNoTracking()
            .Where(s => s.StoreId == storeId)
            .Select(s => (StoreSubscriptionStatus?)s.Status)
            .FirstOrDefaultAsync(cancellationToken);

        return StoreSubscription.IsEntitled(status ?? StoreSubscriptionStatus.Inactive);
    }

    public async Task<CreateSubscriptionCheckoutResponse> CreateCheckoutAsync(
        CreateSubscriptionCheckoutRequest request,
        CancellationToken cancellationToken = default)
    {
        EnsureStripeConfigured();
        await EnsureCanAccessStoreAsync(request.StoreId, cancellationToken);

        var store = await _db.Stores
            .Include(s => s.Owner)
            .FirstOrDefaultAsync(s => s.Id == request.StoreId, cancellationToken)
            ?? throw new InvalidOperationException("Store not found.");

        if (IsOwnerBillingExempt(store.Owner))
            throw new InvalidOperationException("This account is billing-exempt and does not need a subscription.");

        if (string.IsNullOrWhiteSpace(_options.ManagerPriceId))
            throw new InvalidOperationException("Manager subscription price is not configured.");

        var existing = await _db.StoreSubscriptions
            .FirstOrDefaultAsync(s => s.StoreId == request.StoreId, cancellationToken);

        if (existing is not null && StoreSubscription.IsEntitled(existing.Status))
            throw new InvalidOperationException("This store already has an active subscription.");

        StripeConfiguration.ApiKey = _options.SecretKey;
        var customerId = existing?.StripeCustomerId;
        if (string.IsNullOrWhiteSpace(customerId))
        {
            var customerService = new CustomerService();
            var customer = await customerService.CreateAsync(new CustomerCreateOptions
            {
                Email = store.Owner.Email,
                Name = store.Owner.FullName,
                Metadata = new Dictionary<string, string>
                {
                    ["store_id"] = store.Id.ToString(),
                    ["owner_id"] = store.OwnerId.ToString(),
                },
            }, cancellationToken: cancellationToken);
            customerId = customer.Id;

            if (existing is null)
            {
                existing = new StoreSubscription
                {
                    StoreId = store.Id,
                    StripeCustomerId = customerId,
                    Status = StoreSubscriptionStatus.Incomplete,
                };
                _db.StoreSubscriptions.Add(existing);
            }
            else
            {
                existing.StripeCustomerId = customerId;
            }

            await _db.SaveChangesAsync(cancellationToken);
        }

        var successUrl = ReplaceStoreToken(
            string.IsNullOrWhiteSpace(request.SuccessUrl) ? _options.ManagerBillingSuccessUrl : request.SuccessUrl!,
            store.Id);
        var cancelUrl = ReplaceStoreToken(
            string.IsNullOrWhiteSpace(request.CancelUrl) ? _options.ManagerBillingCancelUrl : request.CancelUrl!,
            store.Id);

        var sessionService = new SessionService();
        var session = await sessionService.CreateAsync(new SessionCreateOptions
        {
            Mode = "subscription",
            Customer = customerId,
            SuccessUrl = successUrl,
            CancelUrl = cancelUrl,
            ClientReferenceId = store.Id.ToString(),
            Metadata = new Dictionary<string, string>
            {
                ["store_id"] = store.Id.ToString(),
                ["owner_id"] = store.OwnerId.ToString(),
                ["purpose"] = "manager_subscription",
            },
            SubscriptionData = new SessionSubscriptionDataOptions
            {
                Metadata = new Dictionary<string, string>
                {
                    ["store_id"] = store.Id.ToString(),
                    ["owner_id"] = store.OwnerId.ToString(),
                    ["purpose"] = "manager_subscription",
                },
            },
            LineItems =
            [
                new SessionLineItemOptions
                {
                    Price = _options.ManagerPriceId,
                    Quantity = 1,
                },
            ],
        }, cancellationToken: cancellationToken);

        if (string.IsNullOrWhiteSpace(session.Url))
            throw new InvalidOperationException("Stripe checkout session could not be created.");

        return new CreateSubscriptionCheckoutResponse(session.Url, session.Id);
    }

    public async Task<CreateBillingPortalResponse> CreatePortalAsync(
        CreateBillingPortalRequest request,
        CancellationToken cancellationToken = default)
    {
        EnsureStripeConfigured();
        await EnsureCanAccessStoreAsync(request.StoreId, cancellationToken);

        var sub = await _db.StoreSubscriptions.AsNoTracking()
            .FirstOrDefaultAsync(s => s.StoreId == request.StoreId, cancellationToken)
            ?? throw new InvalidOperationException("No billing customer for this store yet. Subscribe first.");

        if (string.IsNullOrWhiteSpace(sub.StripeCustomerId))
            throw new InvalidOperationException("No Stripe customer linked to this store.");

        var returnUrl = ReplaceStoreToken(
            string.IsNullOrWhiteSpace(request.ReturnUrl) ? _options.ManagerBillingPortalReturnUrl : request.ReturnUrl!,
            request.StoreId);

        StripeConfiguration.ApiKey = _options.SecretKey;
        var portal = await new Stripe.BillingPortal.SessionService().CreateAsync(
            new Stripe.BillingPortal.SessionCreateOptions
            {
                Customer = sub.StripeCustomerId,
                ReturnUrl = returnUrl,
            },
            cancellationToken: cancellationToken);

        if (string.IsNullOrWhiteSpace(portal.Url))
            throw new InvalidOperationException("Could not open the Stripe billing portal.");

        return new CreateBillingPortalResponse(portal.Url);
    }

    public async Task ApplyCheckoutCompletedAsync(
        OwnerBillingCheckoutCompleted data,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(data.SubscriptionId))
        {
            _logger.LogWarning("Subscription checkout {SessionId} completed without subscription id.", data.SessionId);
            return;
        }

        StripeConfiguration.ApiKey = _options.SecretKey;
        var subscription = await new SubscriptionService().GetAsync(data.SubscriptionId, cancellationToken: cancellationToken);

        Guid? storeId = data.StoreId;
        if (storeId is null
            && subscription.Metadata.TryGetValue("store_id", out var raw)
            && Guid.TryParse(raw, out var parsed))
        {
            storeId = parsed;
        }

        if (storeId is null || storeId == Guid.Empty)
        {
            _logger.LogWarning("Could not resolve store for subscription checkout {SessionId}.", data.SessionId);
            return;
        }

        await UpsertFromStripeAsync(
            storeId.Value,
            subscription,
            data.CustomerId ?? subscription.CustomerId,
            cancellationToken);
    }

    public async Task ApplySubscriptionSnapshotAsync(
        OwnerBillingSubscriptionSnapshot data,
        CancellationToken cancellationToken = default)
    {
        Guid? storeId = data.StoreId;
        if (storeId is null && !string.IsNullOrWhiteSpace(data.SubscriptionId))
        {
            storeId = await _db.StoreSubscriptions.AsNoTracking()
                .Where(s => s.StripeSubscriptionId == data.SubscriptionId)
                .Select(s => (Guid?)s.StoreId)
                .FirstOrDefaultAsync(cancellationToken);
        }

        if (storeId is null && !string.IsNullOrWhiteSpace(data.CustomerId))
        {
            storeId = await _db.StoreSubscriptions.AsNoTracking()
                .Where(s => s.StripeCustomerId == data.CustomerId)
                .Select(s => (Guid?)s.StoreId)
                .FirstOrDefaultAsync(cancellationToken);
        }

        if (storeId is null)
        {
            _logger.LogWarning("Subscription snapshot {SubscriptionId} could not be matched to a store.", data.SubscriptionId);
            return;
        }

        var entity = await GetOrCreateAsync(storeId.Value, cancellationToken);
        entity.StripeSubscriptionId = data.SubscriptionId;
        if (!string.IsNullOrWhiteSpace(data.CustomerId))
            entity.StripeCustomerId = data.CustomerId;
        if (!string.IsNullOrWhiteSpace(data.PriceId))
            entity.StripePriceId = data.PriceId;
        entity.Status = MapStatus(data.Status);
        entity.CurrentPeriodEndUtc = data.CurrentPeriodEndUtc;
        await _db.SaveChangesAsync(cancellationToken);
    }

    private async Task UpsertFromStripeAsync(
        Guid storeId,
        Subscription subscription,
        string? customerId,
        CancellationToken cancellationToken)
    {
        var entity = await GetOrCreateAsync(storeId, cancellationToken);
        entity.StripeSubscriptionId = subscription.Id;
        if (!string.IsNullOrWhiteSpace(customerId))
            entity.StripeCustomerId = customerId;
        entity.StripePriceId = subscription.Items?.Data?.FirstOrDefault()?.Price?.Id ?? _options.ManagerPriceId;
        entity.Status = MapStatus(subscription.Status);
        entity.CurrentPeriodEndUtc = StripeSubscriptionHelpers.GetCurrentPeriodEndUtc(subscription);
        await _db.SaveChangesAsync(cancellationToken);
    }

    private async Task<StoreSubscription> GetOrCreateAsync(Guid storeId, CancellationToken cancellationToken)
    {
        var entity = await _db.StoreSubscriptions.FirstOrDefaultAsync(s => s.StoreId == storeId, cancellationToken);
        if (entity is not null)
            return entity;

        entity = new StoreSubscription
        {
            StoreId = storeId,
            Status = StoreSubscriptionStatus.Inactive,
        };
        _db.StoreSubscriptions.Add(entity);
        return entity;
    }

    private async Task EnsureCanAccessStoreAsync(Guid storeId, CancellationToken cancellationToken)
    {
        if (_storeScope.CanAccessAllStores)
            return;

        var allowed = await _storeScope.GetAccessibleStoreIdsAsync(cancellationToken);
        if (!allowed.Contains(storeId))
            throw new UnauthorizedAccessException("You do not have access to this store.");
    }

    private void EnsureStripeConfigured()
    {
        if (!_options.Enabled)
            throw new InvalidOperationException("Online payments are not enabled.");
        if (string.IsNullOrWhiteSpace(_options.SecretKey))
            throw new InvalidOperationException("Stripe secret key is not configured.");
    }

    private bool IsOwnerBillingExempt(User owner)
        => owner.BillingExempt || IsEmailBillingExempt(owner.Email);

    private bool IsEmailBillingExempt(string? email)
    {
        if (string.IsNullOrWhiteSpace(email) || string.IsNullOrWhiteSpace(_options.BillingExemptEmails))
            return false;

        var needle = email.Trim().ToLowerInvariant();
        return _options.BillingExemptEmails
            .Split([',', ';', '\n', '\r'], StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .Any(e => e.Equals(needle, StringComparison.OrdinalIgnoreCase));
    }

    private static string ReplaceStoreToken(string url, Guid storeId)
        => url.Replace("{STORE_ID}", storeId.ToString(), StringComparison.OrdinalIgnoreCase);

    internal static StoreSubscriptionStatus MapStatus(string? stripeStatus)
        => (stripeStatus ?? "").Trim().ToLowerInvariant() switch
        {
            "active" => StoreSubscriptionStatus.Active,
            "trialing" => StoreSubscriptionStatus.Trialing,
            "past_due" => StoreSubscriptionStatus.PastDue,
            "canceled" or "cancelled" => StoreSubscriptionStatus.Canceled,
            "incomplete" or "incomplete_expired" => StoreSubscriptionStatus.Incomplete,
            "unpaid" => StoreSubscriptionStatus.PastDue,
            _ => StoreSubscriptionStatus.Inactive,
        };
}