using FluentValidation;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Supermarket.Application.Analytics.Interfaces;
using Supermarket.Application.Auth.Interfaces;
using Supermarket.Application.Auth.Models;
using Supermarket.Application.Auth.Validation;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Application.Common.Models;
using Supermarket.Application.Common.Validation;
using Supermarket.Application.Comms.Interfaces;
using Supermarket.Application.Customer.Interfaces;
using Supermarket.Application.Groups.Interfaces;
using Supermarket.Application.Enquiries.Interfaces;
using Supermarket.Application.Leads.Interfaces;
using Supermarket.Application.Leads.Models;
using Supermarket.Application.Leads.Validation;
using Supermarket.Application.Inventory.Interfaces;
using Supermarket.Application.Inventory.Models;
using Supermarket.Application.Inventory.Validation;
using Supermarket.Application.Notifications.Interfaces;
using Supermarket.Application.OwnerTasks.Interfaces;
using Supermarket.Application.Posters.Interfaces;
using Supermarket.Application.PickupVisits.Interfaces;
using Supermarket.Application.Pos.Interfaces;
using Supermarket.Application.Profile.Interfaces;
using Supermarket.Application.Suppliers.Interfaces;
using Supermarket.Application.WooCommerce.Interfaces;
using Supermarket.Application.Billing.Interfaces;
using Supermarket.Application.Banners.Interfaces;
using Supermarket.Application.Stores.Interfaces;
using Supermarket.Application.Wallet.Interfaces;
using Supermarket.Infrastructure.Billing;
using Supermarket.Infrastructure.Banners;
using Supermarket.Infrastructure.Wallet;
using Supermarket.Infrastructure.AI;
using Supermarket.Infrastructure.Analytics;
using Supermarket.Infrastructure.Auth;
using Supermarket.Infrastructure.Barcode;
using Supermarket.Infrastructure.Comms;
using Supermarket.Infrastructure.Customer;
using Supermarket.Infrastructure.Enquiries;
using Supermarket.Infrastructure.Leads;
using Supermarket.Application.Delivery.Interfaces;
using Supermarket.Application.Orders.Interfaces;
using Supermarket.Application.Orders.Models;
using Supermarket.Application.Payments.Interfaces;
using Supermarket.Domain.Enums;
using Supermarket.Infrastructure.Delivery;
using Supermarket.Infrastructure.Orders;
using Supermarket.Infrastructure.Payments;
using Supermarket.Infrastructure.PickupVisits;
using Supermarket.Infrastructure.Integrations;
using Supermarket.Infrastructure.Inventory;
using Supermarket.Infrastructure.Inventory.Invoices;
using Supermarket.Infrastructure.Notifications;
using Supermarket.Infrastructure.OwnerTasks;
using Supermarket.Infrastructure.Persistence;
using Supermarket.Infrastructure.Persistence.Interceptors;
using Supermarket.Infrastructure.Posters;
using Supermarket.Infrastructure.Pos;
using Supermarket.Infrastructure.Profile;
using Supermarket.Infrastructure.Storage;
using Supermarket.Infrastructure.Stores;
using Supermarket.Infrastructure.Suppliers;
using Supermarket.Infrastructure.Warmup;
using Supermarket.Infrastructure.WooCommerce;

namespace Supermarket.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructure(this IServiceCollection services, IConfiguration configuration)
    {
        var connectionString = PostgresConnectionStringNormalizer.LimitPool(
            PostgresConnectionStringNormalizer.Normalize(
                configuration.GetConnectionString("DefaultConnection") ?? string.Empty));

        var ai = BuildAiOptions(configuration);
        var posterAi = BuildPosterAiOptions(configuration);
        services.AddSingleton(ai);
        services.AddSingleton(posterAi);
        // Customer chat uses a local fallback for now (no OpenAI/Ollama spend).
        // Poster generation still uses Ai.OpenAiApiKey via OpenAiImageClient.
        services.AddScoped<IAiChatClient>(_ => new FallbackAiChatClient());

        services.Configure<AzureStorageOptions>(o =>
        {
            var section = configuration.GetSection(AzureStorageOptions.SectionName);
            o.ConnectionString = section["ConnectionString"] ?? string.Empty;
            o.ProductImagesContainer = section["ProductImagesContainer"] ?? "product-images";
            o.PosterBackgroundsContainer = section["PosterBackgroundsContainer"] ?? "poster-backgrounds";
            o.PosInboxContainer = section["PosInboxContainer"] ?? "pos-inbox";
        });
        services.Configure<SmtpOptions>(o =>
        {
            var s = configuration.GetSection(SmtpOptions.SectionName);
            o.Host = s["Host"] ?? "smtp.gmail.com";
            o.Port = int.TryParse(s["Port"], out var p) ? p : 587;
            o.Username = s["Username"] ?? string.Empty;
            o.Password = s["Password"] ?? string.Empty;
            o.FromEmail = s["FromEmail"] ?? string.Empty;
            o.FromName = s["FromName"] ?? "NoWasteMart";
            o.ReplyToEmail = s["ReplyToEmail"] ?? string.Empty;
            o.EnableSsl = !bool.TryParse(s["EnableSsl"], out var ssl) || ssl;
        });
        services.Configure<PosSyncOptions>(o =>
        {
            var p = configuration.GetSection(PosSyncOptions.SectionName);
            o.InboxDirectory = p["InboxDirectory"] ?? "C:/SupermarketMarketplace/pos-inbox";
        });
        services.Configure<StripeOptions>(o =>
        {
            var s = configuration.GetSection(StripeOptions.SectionName);
            o.SecretKey = s["SecretKey"] ?? string.Empty;
            o.PublishableKey = s["PublishableKey"] ?? string.Empty;
            o.WebhookSecret = s["WebhookSecret"] ?? string.Empty;
            o.MobileReturnUrlScheme = s["MobileReturnUrlScheme"] ?? "nowastemart";
            o.Enabled = bool.TryParse(s["Enabled"], out var enabled) && enabled;
            o.ManagerPriceId = s["ManagerPriceId"] ?? o.ManagerPriceId;
            o.ManagerProductId = s["ManagerProductId"] ?? o.ManagerProductId;
            if (decimal.TryParse(s["ManagerPriceAud"], out var priceAud))
                o.ManagerPriceAud = priceAud;
            o.PresencePriceId = s["PresencePriceId"] ?? o.PresencePriceId;
            o.PresenceProductId = s["PresenceProductId"] ?? o.PresenceProductId;
            if (decimal.TryParse(s["PresencePriceAud"], out var presenceAud))
                o.PresencePriceAud = presenceAud;
            o.SuperManagerPriceId = s["SuperManagerPriceId"] ?? o.SuperManagerPriceId;
            o.SuperManagerProductId = s["SuperManagerProductId"] ?? o.SuperManagerProductId;
            if (decimal.TryParse(s["SuperManagerPriceAud"], out var superAud))
                o.SuperManagerPriceAud = superAud;
            o.ManagerBillingSuccessUrl = s["ManagerBillingSuccessUrl"] ?? o.ManagerBillingSuccessUrl;
            o.ManagerBillingCancelUrl = s["ManagerBillingCancelUrl"] ?? o.ManagerBillingCancelUrl;
            o.ManagerBillingPortalReturnUrl = s["ManagerBillingPortalReturnUrl"] ?? o.ManagerBillingPortalReturnUrl;
            o.ConnectReturnUrl = s["ConnectReturnUrl"] ?? o.ConnectReturnUrl;
            o.ConnectRefreshUrl = s["ConnectRefreshUrl"] ?? o.ConnectRefreshUrl;
            o.BillingExemptEmails = s["BillingExemptEmails"] ?? o.BillingExemptEmails;
        });
        services.AddScoped<IPaymentService, StripePaymentService>();
        services.AddScoped<Supermarket.Application.Payments.Interfaces.IStripePaymentLookup, StripePaymentLookup>();
        services.AddScoped<IStripeConnectService, StripeConnectService>();
        services.AddScoped<IOwnerBillingService, OwnerBillingService>();
        services.AddScoped<LocalPosInboxReader>();
        services.AddScoped<AzureBlobPosInboxReader>();
        services.AddScoped<IPosInboxReader>(sp =>
        {
            var azure = sp.GetRequiredService<Microsoft.Extensions.Options.IOptions<AzureStorageOptions>>().Value;
            return azure.IsConfigured
                ? sp.GetRequiredService<AzureBlobPosInboxReader>()
                : sp.GetRequiredService<LocalPosInboxReader>();
        });
        services.Configure<WooCommerceOptions>(o =>
        {
            var s = configuration.GetSection(WooCommerceOptions.SectionName);
            o.DefaultExpiryMetaKey = s["DefaultExpiryMetaKey"] ?? "expiry_date";
            o.DefaultExpiryDays = int.TryParse(s["DefaultExpiryDays"], out var days) ? days : 90;
            var b = s.GetSection("Bootstrap");
            o.Bootstrap.Enabled = bool.TryParse(b["Enabled"], out var enabled) && enabled;
            o.Bootstrap.SiteUrl = b["SiteUrl"];
            o.Bootstrap.ConsumerKey = b["ConsumerKey"];
            o.Bootstrap.ConsumerSecret = b["ConsumerSecret"];
            o.Bootstrap.ExpiryMetaKey = b["ExpiryMetaKey"];
            o.Bootstrap.StoreCode = b["StoreCode"];
            o.Bootstrap.StoreName = b["StoreName"];
            o.Bootstrap.OwnerEmail = b["OwnerEmail"];
            o.Bootstrap.OwnerPassword = b["OwnerPassword"];
            o.Bootstrap.OwnerFullName = b["OwnerFullName"];
            o.Bootstrap.RunSyncOnStartup = bool.TryParse(b["RunSyncOnStartup"], out var run) && run;
        });

        services.AddHttpClient<WooCommerceApiClient>(client =>
        {
            client.Timeout = TimeSpan.FromSeconds(45);
        });
        services.AddHttpClient<OpenFactsBarcodeProvider>(client =>
        {
            client.Timeout = TimeSpan.FromSeconds(8);
        });
        services.AddHttpClient<OpenFoodFactsNutritionService>(client =>
        {
            client.Timeout = TimeSpan.FromSeconds(8);
        });
        services.AddHttpClient<OpenAiImageClient>((sp, client) =>
        {
            client.Timeout = TimeSpan.FromMinutes(2);
        });
        services.AddScoped<INutritionLookupService>(sp => sp.GetRequiredService<OpenFoodFactsNutritionService>());
        services.AddScoped<IExternalBarcodeProvider>(sp => sp.GetRequiredService<OpenFactsBarcodeProvider>());
        services.AddScoped<IBarcodeScanService, BarcodeScanService>();
        services.AddScoped<IImageStorageService, AzureBlobImageStorageService>();
        services.AddScoped<IEmailSender, SmtpEmailSender>();
        services.AddScoped<IOwnerEndOfDayEmailService, OwnerEndOfDayEmailService>();

        services.AddSingleton<AuditableEntityInterceptor>();

        services.AddDbContext<ApplicationDbContext>((sp, options) =>
        {
            options.UseNpgsql(connectionString, npgsql =>
                npgsql.MigrationsAssembly(typeof(ApplicationDbContext).Assembly.FullName));
            options.AddInterceptors(sp.GetRequiredService<AuditableEntityInterceptor>());
        });

        services.AddScoped<IApplicationDbContext>(sp => sp.GetRequiredService<ApplicationDbContext>());

        services.AddScoped<IJwtTokenGenerator, JwtTokenGenerator>();
        services.AddHttpContextAccessor();
        services.AddScoped<ICurrentUser, CurrentUser>();
        services.AddScoped<IStoreScopeService, StoreScopeService>();
        services.AddScoped<IStoreProvisioningService, StoreProvisioningService>();
        services.AddHttpClient("store-geocoder", client =>
        {
            client.BaseAddress = new Uri("https://photon.komoot.io/");
            client.Timeout = TimeSpan.FromSeconds(8);
            client.DefaultRequestHeaders.UserAgent.ParseAdd("InfiCartStoreGeocoder/1.0");
        });
        services.AddScoped<IStoreGeocoder, PhotonStoreGeocoder>();

        services.AddMemoryCache();
        services.AddSingleton<IPasswordHasher, PasswordHasherAdapter>();
        services.AddSingleton<OidcJwksCache>();
        services.AddScoped<IAuthService, AuthService>();
        services.AddHttpClient("oidc-jwks", client =>
        {
            client.Timeout = TimeSpan.FromSeconds(10);
        });
        services.AddHttpClient("product-image-fetch", client =>
        {
            client.Timeout = TimeSpan.FromSeconds(30);
        });
        services.AddScoped<IProductImageAutoFillService, ProductImageAutoFillService>();
        services.AddScoped<IInventoryService, InventoryService>();
        services.AddScoped<IOwnerProductCatalogService, OwnerProductCatalogService>();
        services.AddScoped<ICustomerCatalogService, CustomerCatalogService>();
        services.AddScoped<IApiWarmupService, ApiWarmupService>();
        services.AddScoped<ICustomerCommerceService, CustomerCommerceService>();
        services.AddScoped<IGroupOrderService, GroupOrderService>();
        services.AddScoped<IShoppingListService, ShoppingListService>();
        services.AddScoped<ICustomerAddressService, CustomerAddressService>();
        services.AddScoped<IStockWatchService, StockWatchService>();
        services.AddScoped<IImperfectSaleWatchService, ImperfectSaleWatchService>();
        services.AddScoped<IStoreEnquiryService, StoreEnquiryService>();
        services.AddScoped<IOwnerJoinLeadService, OwnerJoinLeadService>();
        services.Configure<DoorDashOptions>(o =>
        {
            var d = configuration.GetSection(DoorDashOptions.SectionName);
            o.Enabled = bool.TryParse(d["Enabled"], out var enabled) && enabled;
            o.Environment = d["Environment"] ?? "sandbox";
            o.DeveloperId = d["DeveloperId"] ?? string.Empty;
            o.KeyId = d["KeyId"] ?? string.Empty;
            o.SigningSecret = d["SigningSecret"] ?? string.Empty;
            o.WebhookUsername = d["WebhookUsername"] ?? string.Empty;
            o.WebhookPassword = d["WebhookPassword"] ?? string.Empty;
        });
        services.AddHttpClient<DoorDashDriveClient>(client =>
        {
            client.BaseAddress = new Uri("https://openapi.doordash.com/");
            client.Timeout = TimeSpan.FromSeconds(20);
        });
        services.AddScoped<IDoorDashDriveService, DoorDashDriveService>();
        services.AddScoped<IOrderService, OrderService>();
        services.AddScoped<ICustomerWalletService, CustomerWalletService>();
        services.AddScoped<IStoreBannerService, StoreBannerService>();
        services.AddScoped<IPickupVisitService, PickupVisitService>();
        services.AddScoped<IPosIntegrationService, PosIntegrationService>();
        services.AddScoped<IPosCredentialService, PosCredentialService>();
        services.AddScoped<ICommsService, CommsService>();
        services.AddScoped<IAnalyticsService, AnalyticsService>();
        services.AddScoped<INotificationService, NotificationService>();
        services.AddScoped<ICustomerPushService, CustomerPushService>();
        services.AddScoped<ICustomerDealReminderService, CustomerDealReminderService>();
        services.AddHttpClient("expo-push");
        services.AddScoped<IOwnerTaskService, OwnerTaskService>();
        services.AddScoped<IOwnerProfileService, OwnerProfileService>();
        services.AddScoped<IStoreSupplierService, StoreSupplierService>();
        services.Configure<DocumentIntelligenceOptions>(o =>
        {
            var s = configuration.GetSection(DocumentIntelligenceOptions.SectionName);
            o.Endpoint = s["Endpoint"] ?? string.Empty;
            o.ApiKey = s["ApiKey"] ?? string.Empty;
        });
        services.AddScoped<IInvoiceLayoutOcrService, AzureInvoiceLayoutOcrService>();
        services.AddHttpClient<IInvoiceAiConvertService, OpenAiInvoiceConvertService>((sp, client) =>
        {
            var ai = sp.GetRequiredService<AiProviderOptions>();
            var baseUrl = string.IsNullOrWhiteSpace(ai.OpenAiBaseUrl)
                ? "https://api.openai.com/v1/"
                : ai.OpenAiBaseUrl.TrimEnd('/') + "/";
            client.BaseAddress = new Uri(baseUrl);
            client.Timeout = TimeSpan.FromMinutes(3);
        });
        services.AddScoped<IInvoiceParseService, InvoiceParseService>();
        services.AddScoped<IInvoiceUsageService, InvoiceUsageService>();
        services.AddScoped<IWooCommerceIntegrationService, WooCommerceIntegrationService>();
        services.AddScoped<IPosterBackgroundService, PosterBackgroundService>();
        services.AddScoped<IPosterProductCutoutService, PosterProductCutoutService>();
        services.AddScoped<IPosterGenerationService, PosterGenerationService>();
        services.AddScoped<IGeneratedAppPosterService, GeneratedAppPosterService>();
        services.AddScoped<IPosterUsageService, PosterUsageService>();

        services.AddScoped<IValidator<RegisterRequest>, RegisterRequestValidator>();
        services.AddScoped<IValidator<RequestRegistrationInviteRequest>, RequestRegistrationInviteRequestValidator>();
        services.AddScoped<IValidator<CompleteRegistrationRequest>, CompleteRegistrationRequestValidator>();
        services.AddScoped<IValidator<LoginRequest>, LoginRequestValidator>();
        services.AddScoped<IValidator<RefreshRequest>, RefreshRequestValidator>();
        services.AddScoped<IValidator<UpdateCurrentUserRequest>, UpdateCurrentUserRequestValidator>();
        services.AddScoped<IValidator<CreateStoreRequest>, CreateStoreRequestValidator>();
        services.AddScoped<IValidator<SetExpiryBySkuRequest>, SetExpiryBySkuRequestValidator>();
        services.AddScoped<IValidator<SetExpiryByBarcodeRequest>, SetExpiryByBarcodeRequestValidator>();
        services.AddScoped<IValidator<ReceiveStockByBarcodeRequest>, ReceiveStockByBarcodeRequestValidator>();
        services.AddScoped<IValidator<ReceiveStockBatchRequest>, ReceiveStockBatchRequestValidator>();
        services.AddScoped<IValidator<ImportBuyHistoryBatchRequest>, ImportBuyHistoryBatchRequestValidator>();
        services.AddScoped<IValidator<OwnerJoinLeadRequest>, OwnerJoinLeadRequestValidator>();

        return services;
    }

    private static AiProviderOptions BuildAiOptions(IConfiguration configuration)
    {
        var section = configuration.GetSection(AiProviderOptions.SectionName);
        return new AiProviderOptions
        {
            OpenAiApiKey = section["OpenAiApiKey"] ?? string.Empty,
            OpenAiBaseUrl = section["OpenAiBaseUrl"] ?? "https://api.openai.com/v1",
            InvoiceModel = section["InvoiceModel"] ?? "gpt-6-luna"
        };
    }

    private static PosterAiOptions BuildPosterAiOptions(IConfiguration configuration)
    {
        var section = configuration.GetSection(PosterAiOptions.SectionName);
        return new PosterAiOptions
        {
            Enabled = !bool.TryParse(section["Enabled"], out var enabled) || enabled,
            ImageModel = section["ImageModel"] ?? "gpt-image-2.6-sunburst",
            ImageSize = section["ImageSize"] ?? "1024x1280",
            ImageQuality = section["ImageQuality"] ?? "medium",
            CutoutEnabled = !bool.TryParse(section["CutoutEnabled"], out var cutoutEnabled) || cutoutEnabled,
            CutoutModel = section["CutoutModel"] ?? "gpt-image-2.6-sunburst",
            CutoutQuality = section["CutoutQuality"] ?? "medium",
            CacheHours = int.TryParse(section["CacheHours"], out var hours) ? hours : 168,
            PromptVersion = section["PromptVersion"] ?? "v3-full-ai"
        };
    }
}
