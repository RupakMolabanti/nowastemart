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
using Supermarket.Application.Inventory.Interfaces;
using Supermarket.Application.Inventory.Models;
using Supermarket.Application.Inventory.Validation;
using Supermarket.Application.Notifications.Interfaces;
using Supermarket.Application.OwnerTasks.Interfaces;
using Supermarket.Application.PickupVisits.Interfaces;
using Supermarket.Application.Pos.Interfaces;
using Supermarket.Application.Profile.Interfaces;
using Supermarket.Application.WooCommerce.Interfaces;
using Supermarket.Infrastructure.AI;
using Supermarket.Infrastructure.Analytics;
using Supermarket.Infrastructure.Auth;
using Supermarket.Infrastructure.Barcode;
using Supermarket.Infrastructure.Comms;
using Supermarket.Infrastructure.Customer;
using Supermarket.Infrastructure.PickupVisits;
using Supermarket.Infrastructure.Integrations;
using Supermarket.Infrastructure.Inventory;
using Supermarket.Infrastructure.Notifications;
using Supermarket.Infrastructure.OwnerTasks;
using Supermarket.Infrastructure.Persistence;
using Supermarket.Infrastructure.Persistence.Interceptors;
using Supermarket.Infrastructure.Pos;
using Supermarket.Infrastructure.Profile;
using Supermarket.Infrastructure.Storage;
using Supermarket.Infrastructure.Stores;
using Supermarket.Infrastructure.WooCommerce;

namespace Supermarket.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructure(this IServiceCollection services, IConfiguration configuration)
    {
        var connectionString = NeonConnectionStringNormalizer.Normalize(
            configuration.GetConnectionString("DefaultConnection") ?? string.Empty);

        var ai = BuildAiOptions(configuration);
        services.AddSingleton(ai);
        services.AddTransient(sp => new OpenAiChatClient(new HttpClient(), new Microsoft.Extensions.Options.OptionsWrapper<AiProviderOptions>(sp.GetRequiredService<AiProviderOptions>())));
        services.AddTransient(sp => new OllamaChatClient(new HttpClient(), new Microsoft.Extensions.Options.OptionsWrapper<AiProviderOptions>(sp.GetRequiredService<AiProviderOptions>())));
        services.AddScoped<IAiChatClient>(sp =>
        {
            var opts = sp.GetRequiredService<AiProviderOptions>();
            return opts.Provider.ToLowerInvariant() switch
            {
                "openai" => sp.GetRequiredService<OpenAiChatClient>(),
                "ollama" => sp.GetRequiredService<OllamaChatClient>(),
                _ => new FallbackAiChatClient()
            };
        });

        services.Configure<CloudinaryOptions>(o =>
        {
            var section = configuration.GetSection(CloudinaryOptions.SectionName);
            o.CloudName = section["CloudName"] ?? string.Empty;
            o.ApiKey = section["ApiKey"] ?? string.Empty;
            o.ApiSecret = section["ApiSecret"] ?? string.Empty;
        });
        services.Configure<SmtpOptions>(o =>
        {
            var s = configuration.GetSection(SmtpOptions.SectionName);
            o.Host = s["Host"] ?? "smtp.gmail.com";
            o.Port = int.TryParse(s["Port"], out var p) ? p : 587;
            o.Username = s["Username"] ?? string.Empty;
            o.Password = s["Password"] ?? string.Empty;
            o.FromEmail = s["FromEmail"] ?? string.Empty;
            o.FromName = s["FromName"] ?? "Supermarket Alerts";
            o.ReplyToEmail = s["ReplyToEmail"] ?? string.Empty;
            o.EnableSsl = !bool.TryParse(s["EnableSsl"], out var ssl) || ssl;
        });
        services.Configure<PosSyncOptions>(o =>
        {
            var p = configuration.GetSection(PosSyncOptions.SectionName);
            o.InboxDirectory = p["InboxDirectory"] ?? "C:/SupermarketMarketplace/pos-inbox";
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
            o.Bootstrap.RunSyncOnStartup = !bool.TryParse(b["RunSyncOnStartup"], out var run) || run;
        });

        services.AddHttpClient<WooCommerceApiClient>();
        services.AddHttpClient<OpenFactsBarcodeProvider>(client =>
        {
            client.Timeout = TimeSpan.FromSeconds(8);
        });
        services.AddHttpClient<OpenFoodFactsNutritionService>(client =>
        {
            client.Timeout = TimeSpan.FromSeconds(8);
        });
        services.AddScoped<INutritionLookupService>(sp => sp.GetRequiredService<OpenFoodFactsNutritionService>());
        services.AddScoped<IExternalBarcodeProvider>(sp => sp.GetRequiredService<OpenFactsBarcodeProvider>());
        services.AddScoped<IBarcodeScanService, BarcodeScanService>();
        services.AddScoped<IImageStorageService, CloudinaryImageStorageService>();
        services.AddScoped<IEmailSender, SmtpEmailSender>();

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

        services.AddSingleton<IPasswordHasher, PasswordHasherAdapter>();
        services.AddScoped<IAuthService, AuthService>();
        services.AddScoped<IInventoryService, InventoryService>();
        services.AddScoped<IOwnerProductCatalogService, OwnerProductCatalogService>();
        services.AddScoped<ICustomerCatalogService, CustomerCatalogService>();
        services.AddScoped<ICustomerCommerceService, CustomerCommerceService>();
        services.AddScoped<IPickupVisitService, PickupVisitService>();
        services.AddScoped<IPosIntegrationService, PosIntegrationService>();
        services.AddScoped<IPosCredentialService, PosCredentialService>();
        services.AddScoped<ICommsService, CommsService>();
        services.AddScoped<IAnalyticsService, AnalyticsService>();
        services.AddScoped<INotificationService, NotificationService>();
        services.AddScoped<IOwnerTaskService, OwnerTaskService>();
        services.AddScoped<IOwnerProfileService, OwnerProfileService>();
        services.AddScoped<IWooCommerceIntegrationService, WooCommerceIntegrationService>();

        services.AddScoped<IValidator<RegisterRequest>, RegisterRequestValidator>();
        services.AddScoped<IValidator<RequestRegistrationInviteRequest>, RequestRegistrationInviteRequestValidator>();
        services.AddScoped<IValidator<CompleteRegistrationRequest>, CompleteRegistrationRequestValidator>();
        services.AddScoped<IValidator<LoginRequest>, LoginRequestValidator>();
        services.AddScoped<IValidator<RefreshRequest>, RefreshRequestValidator>();
        services.AddScoped<IValidator<CreateStoreRequest>, CreateStoreRequestValidator>();
        services.AddScoped<IValidator<SetExpiryBySkuRequest>, SetExpiryBySkuRequestValidator>();
        services.AddScoped<IValidator<SetExpiryByBarcodeRequest>, SetExpiryByBarcodeRequestValidator>();
        services.AddScoped<IValidator<ReceiveStockByBarcodeRequest>, ReceiveStockByBarcodeRequestValidator>();
        services.AddScoped<IValidator<ReceiveStockBatchRequest>, ReceiveStockBatchRequestValidator>();

        return services;
    }

    private static AiProviderOptions BuildAiOptions(IConfiguration configuration)
    {
        var section = configuration.GetSection(AiProviderOptions.SectionName);
        return new AiProviderOptions
        {
            Provider = section["Provider"] ?? "fallback",
            OpenAiApiKey = section["OpenAiApiKey"] ?? string.Empty,
            OpenAiModel = section["OpenAiModel"] ?? "gpt-4o-mini",
            OpenAiBaseUrl = section["OpenAiBaseUrl"] ?? "https://api.openai.com/v1",
            OllamaBaseUrl = section["OllamaBaseUrl"] ?? "http://localhost:11434",
            OllamaModel = section["OllamaModel"] ?? "llama3.1"
        };
    }
}
