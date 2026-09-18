using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Stripe;
using Supermarket.Application.Auth.Interfaces;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Application.Payments.Interfaces;
using Supermarket.Application.Payments.Models;

namespace Supermarket.Infrastructure.Payments;

public sealed class StripeConnectService : IStripeConnectService
{
    private readonly IApplicationDbContext _db;
    private readonly IStoreScopeService _storeScope;
    private readonly StripeOptions _options;
    private readonly ILogger<StripeConnectService> _logger;

    public StripeConnectService(
        IApplicationDbContext db,
        IStoreScopeService storeScope,
        IOptions<StripeOptions> options,
        ILogger<StripeConnectService> logger)
    {
        _db = db;
        _storeScope = storeScope;
        _options = options.Value;
        _logger = logger;
    }

    public async Task<StoreConnectStatusDto> GetStatusAsync(Guid storeId, CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);
        var store = await _db.Stores.AsNoTracking()
            .FirstOrDefaultAsync(s => s.Id == storeId, cancellationToken)
            ?? throw new InvalidOperationException("Store not found.");

        return ToStatus(store);
    }

    public async Task<StoreConnectStatusDto> RefreshStatusAsync(Guid storeId, CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);
        var store = await _db.Stores.FirstOrDefaultAsync(s => s.Id == storeId, cancellationToken)
            ?? throw new InvalidOperationException("Store not found.");

        if (string.IsNullOrWhiteSpace(store.StripeConnectAccountId))
            return ToStatus(store);

        EnsureConfigured();
        StripeConfiguration.ApiKey = _options.SecretKey;
        var account = await new AccountService().GetAsync(store.StripeConnectAccountId, cancellationToken: cancellationToken);
        ApplyAccountFlags(store, account);
        await _db.SaveChangesAsync(cancellationToken);
        return ToStatus(store);
    }

    public async Task<StoreConnectOnboardResponse> StartOnboardingAsync(
        Guid storeId,
        string? returnUrl,
        string? refreshUrl,
        CancellationToken cancellationToken = default)
    {
        EnsureConfigured();
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);

        var store = await _db.Stores.FirstOrDefaultAsync(s => s.Id == storeId, cancellationToken)
            ?? throw new InvalidOperationException("Store not found.");

        StripeConfiguration.ApiKey = _options.SecretKey;
        var accountService = new AccountService();

        if (string.IsNullOrWhiteSpace(store.StripeConnectAccountId))
        {
            var account = await accountService.CreateAsync(new AccountCreateOptions
            {
                Type = "express",
                Country = "AU",
                Email = await _db.Users.AsNoTracking()
                    .Where(u => u.Id == store.OwnerId)
                    .Select(u => u.Email)
                    .FirstOrDefaultAsync(cancellationToken),
                Capabilities = new AccountCapabilitiesOptions
                {
                    CardPayments = new AccountCapabilitiesCardPaymentsOptions { Requested = true },
                    Transfers = new AccountCapabilitiesTransfersOptions { Requested = true },
                },
                BusinessProfile = new AccountBusinessProfileOptions
                {
                    Name = store.Name,
                    ProductDescription = "Grocery and supermarket orders via No Waste Mart",
                    Url = "https://nowastemart.com",
                },
                Metadata = new Dictionary<string, string>
                {
                    ["store_id"] = store.Id.ToString(),
                    ["owner_id"] = store.OwnerId.ToString(),
                },
            }, cancellationToken: cancellationToken);

            store.StripeConnectAccountId = account.Id;
            ApplyAccountFlags(store, account);
            await _db.SaveChangesAsync(cancellationToken);
        }

        var resolvedReturn = ResolveUrl(returnUrl, _options.ConnectReturnUrl, storeId);
        var resolvedRefresh = ResolveUrl(refreshUrl, _options.ConnectRefreshUrl, storeId);

        var link = await new AccountLinkService().CreateAsync(new AccountLinkCreateOptions
        {
            Account = store.StripeConnectAccountId,
            Type = "account_onboarding",
            ReturnUrl = resolvedReturn,
            RefreshUrl = resolvedRefresh,
        }, cancellationToken: cancellationToken);

        if (string.IsNullOrWhiteSpace(link.Url))
            throw new InvalidOperationException("Stripe did not return an onboarding URL.");

        return new StoreConnectOnboardResponse(store.Id, link.Url, store.StripeConnectAccountId!);
    }

    public async Task SyncAccountByStripeIdAsync(string stripeAccountId, CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(stripeAccountId))
            return;

        var store = await _db.Stores.FirstOrDefaultAsync(
            s => s.StripeConnectAccountId == stripeAccountId,
            cancellationToken);
        if (store is null)
        {
            _logger.LogInformation("Connect account {AccountId} is not linked to a store.", stripeAccountId);
            return;
        }

        EnsureConfigured();
        StripeConfiguration.ApiKey = _options.SecretKey;
        var account = await new AccountService().GetAsync(stripeAccountId, cancellationToken: cancellationToken);
        ApplyAccountFlags(store, account);
        await _db.SaveChangesAsync(cancellationToken);
    }

    private StoreConnectStatusDto ToStatus(Domain.Entities.Store store)
    {
        var stripeOn = _options.Enabled && !string.IsNullOrWhiteSpace(_options.SecretKey);
        var hasAccount = !string.IsNullOrWhiteSpace(store.StripeConnectAccountId);
        var ready = hasAccount && store.StripeConnectChargesEnabled;

        string label;
        string? detail;
        if (!stripeOn)
        {
            label = "Stripe offline";
            detail = "Online payouts are not configured on the platform yet.";
        }
        else if (!hasAccount)
        {
            label = "Not connected";
            detail = "Connect your bank with Stripe to receive automatic payouts from online orders.";
        }
        else if (!store.StripeConnectDetailsSubmitted)
        {
            label = "Onboarding incomplete";
            detail = "Finish Stripe onboarding so customers can pay you online.";
        }
        else if (!store.StripeConnectChargesEnabled)
        {
            label = "Under review";
            detail = "Stripe is still verifying your account. Online payouts will unlock when charges are enabled.";
        }
        else if (!store.StripeConnectPayoutsEnabled)
        {
            label = "Connected (payouts pending)";
            detail = "You can accept online payments. Stripe will enable bank payouts when verification finishes.";
        }
        else
        {
            label = "Ready";
            detail = "Online order payments are automatically sent to your Stripe balance, then to your bank.";
        }

        return new StoreConnectStatusDto(
            store.Id,
            store.Name,
            stripeOn,
            hasAccount,
            store.StripeConnectDetailsSubmitted,
            store.StripeConnectChargesEnabled,
            store.StripeConnectPayoutsEnabled,
            ready,
            label,
            detail,
            store.StripeConnectUpdatedAtUtc);
    }

    private static void ApplyAccountFlags(Domain.Entities.Store store, Account account)
    {
        store.StripeConnectDetailsSubmitted = account.DetailsSubmitted;
        store.StripeConnectChargesEnabled = account.ChargesEnabled;
        store.StripeConnectPayoutsEnabled = account.PayoutsEnabled;
        store.StripeConnectUpdatedAtUtc = DateTime.UtcNow;
    }

    private void EnsureConfigured()
    {
        if (!_options.Enabled || string.IsNullOrWhiteSpace(_options.SecretKey))
            throw new InvalidOperationException("Stripe is not enabled. Contact support.");
    }

    private static string ResolveUrl(string? overrideUrl, string template, Guid storeId)
    {
        var raw = string.IsNullOrWhiteSpace(overrideUrl) ? template : overrideUrl.Trim();
        return raw.Replace("{STORE_ID}", storeId.ToString(), StringComparison.OrdinalIgnoreCase);
    }
}