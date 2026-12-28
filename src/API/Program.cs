using System.Text;
using System.Text.Json.Serialization;
using Hangfire;
using Hangfire.PostgreSql;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi.Models;
using Supermarket.Api.Jobs;
using Supermarket.Api.Middleware;
using Supermarket.Application;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Domain.Entities;
using Supermarket.Domain.Enums;
using Supermarket.Infrastructure;
using Supermarket.Infrastructure.Auth;
using Supermarket.Infrastructure.Inventory;
using Supermarket.Infrastructure.Persistence;

var builder = WebApplication.CreateBuilder(args);

if (builder.Environment.IsDevelopment())
{
    builder.Configuration.AddJsonFile("appsettings.Development.local.json", optional: true, reloadOnChange: true);
}

// Azure sets APPLICATIONINSIGHTS_CONNECTION_STRING when the App Insights resource is linked; without it telemetry stays off.
if (!string.IsNullOrWhiteSpace(builder.Configuration["APPLICATIONINSIGHTS_CONNECTION_STRING"]))
    builder.Services.AddApplicationInsightsTelemetry();

builder.Services.Configure<JwtOptions>(builder.Configuration.GetSection(JwtOptions.SectionName));
var jwt = builder.Configuration.GetSection(JwtOptions.SectionName).Get<JwtOptions>() ?? new JwtOptions();

builder.Services.AddApplication();
builder.Services.AddInfrastructure(builder.Configuration);
builder.Services.AddScoped<WooCommerceSyncJobs>();
builder.Services.AddHostedService<Supermarket.API.Warmup.ApiWarmupHostedService>();

var hangfireConnection = PostgresConnectionStringNormalizer.LimitPool(
    PostgresConnectionStringNormalizer.Normalize(
        builder.Configuration.GetConnectionString("DefaultConnection") ?? string.Empty));
builder.Services.AddHangfire(config => config
    .SetDataCompatibilityLevel(CompatibilityLevel.Version_180)
    .UseSimpleAssemblyNameTypeSerializer()
    .UseRecommendedSerializerSettings()
    .UsePostgreSqlStorage(options => options.UseNpgsqlConnection(hangfireConnection)));
// One worker for catalog sync so a long WooCommerce run cannot occupy every thread.
builder.Services.AddHangfireServer(options =>
{
    options.ServerName = "sync";
    options.WorkerCount = 1;
    options.Queues = ["sync"];
    options.SchedulePollingInterval = TimeSpan.FromSeconds(30);
    options.StopTimeout = TimeSpan.FromSeconds(20);
});
builder.Services.AddHangfireServer(options =>
{
    options.ServerName = "default";
    options.WorkerCount = 1;
    options.Queues = ["default"];
    options.SchedulePollingInterval = TimeSpan.FromSeconds(30);
    options.StopTimeout = TimeSpan.FromSeconds(20);
});

builder.Services.AddControllers()
    .AddJsonOptions(options =>
    {
        options.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter());
    });
builder.Services.AddEndpointsApiExplorer();

builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidateAudience = true,
            ValidateLifetime = true,
            ValidateIssuerSigningKey = true,
            ValidIssuer = jwt.Issuer,
            ValidAudience = jwt.Audience,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwt.Secret)),
            ClockSkew = TimeSpan.FromSeconds(30)
        };
    });

builder.Services.AddAuthorization();
builder.Services.AddCors(options =>
{
    options.AddPolicy("WebClients", policy =>
    {
        if (builder.Environment.IsDevelopment())
        {
            policy.SetIsOriginAllowed(origin =>
            {
                if (!Uri.TryCreate(origin, UriKind.Absolute, out var uri))
                    return false;
                return uri.Host is "localhost" or "127.0.0.1"
                    || uri.Host.StartsWith("192.168.", StringComparison.Ordinal)
                    || uri.Host.StartsWith("10.", StringComparison.Ordinal);
            });
        }
        else
        {
            // Always include marketing + manager origins so Azure App Setting drift
            // cannot break the public join form on www.nowastemart.com.
            var configured = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>()
                ?? [];
            string[] required =
            [
                "https://nowastemart.com",
                "https://www.nowastemart.com",
                "https://manager.nowastemart.com",
                "https://gentle-pond-07e796200.7.azurestaticapps.net",
                "http://localhost:8081",
                "http://127.0.0.1:8081",
                "http://localhost:19006",
                "http://127.0.0.1:19006",
            ];
            var origins = configured
                .Concat(required)
                .Where(o => !string.IsNullOrWhiteSpace(o))
                .Distinct(StringComparer.OrdinalIgnoreCase)
                .ToArray();
            if (origins.Length == 0)
                origins = ["http://localhost:3000"];
            policy.WithOrigins(origins);
        }

        policy.AllowAnyHeader().AllowAnyMethod();
    });
});
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.OnRejected = async (context, token) =>
    {
        context.HttpContext.Response.ContentType = "application/json";
        await context.HttpContext.Response.WriteAsJsonAsync(
            new { message = "Too many requests. Wait a minute and try again.", title = "Rate limit exceeded" },
            token);
    };
    options.AddFixedWindowLimiter("auth", policy =>
    {
        policy.PermitLimit = 30;
        policy.Window = TimeSpan.FromMinutes(1);
        policy.QueueLimit = 0;
    });
    options.AddFixedWindowLimiter("public", policy =>
    {
        policy.PermitLimit = 5;
        policy.Window = TimeSpan.FromMinutes(1);
        policy.QueueLimit = 0;
    });
});

builder.Services.AddSwaggerGen(c =>
{
    c.SwaggerDoc("v1", new OpenApiInfo { Title = "Supermarket API", Version = "v1" });
    c.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme
    {
        Name = "Authorization",
        Type = SecuritySchemeType.Http,
        Scheme = "bearer",
        BearerFormat = "JWT",
        In = ParameterLocation.Header,
        Description = "Enter JWT Bearer token"
    });
    c.AddSecurityRequirement(new OpenApiSecurityRequirement
    {
        {
            new OpenApiSecurityScheme
            {
                Reference = new OpenApiReference
                {
                    Type = ReferenceType.SecurityScheme,
                    Id = "Bearer"
                }
            },
            []
        }
    });
});

var app = builder.Build();

// Answer liveness before auth, billing, or the database. Azure uses this to recycle a frozen process.
app.Use(async (context, next) =>
{
    if (!context.Request.Path.Equals("/api/health", StringComparison.OrdinalIgnoreCase))
    {
        await next();
        return;
    }

    context.Response.StatusCode = StatusCodes.Status200OK;
    await context.Response.WriteAsJsonAsync(new
    {
        status = "Healthy",
        service = "Supermarket.Api",
        utcNow = DateTime.UtcNow
    });
});

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}

app.UseMiddleware<ExceptionHandlingMiddleware>();
if (!app.Environment.IsDevelopment())
    app.UseHttpsRedirection();
app.UseCors("WebClients");
app.UseRateLimiter();
app.UseHangfireDashboard("/hangfire");
app.UseAuthentication();
app.UseAuthorization();
app.UseMiddleware<StoreSubscriptionGateMiddleware>();
app.MapControllers();

// Listen first. Database migration and job setup used to run before the server
// opened its port, so Azure cancelled startup and left the site stopped.
app.Lifetime.ApplicationStarted.Register(() =>
{
    _ = CompleteStartupAsync(app);
});

app.Run();

static async Task CompleteStartupAsync(WebApplication app)
{
    try
    {
        using var scope = app.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        await db.Database.MigrateAsync();
        await SeedMasterAdminsAsync(app);
        await SeedBillingExemptOwnersAsync(app);
        await BootstrapWooCommerceAsync(app);
        RegisterRecurringJobs();
    }
    catch (Exception ex)
    {
        app.Logger.LogError(ex, "The API is listening, but startup database work failed.");
    }
}

static void RegisterRecurringJobs()
{
    const string syncQueue = "sync";
    RecurringJob.AddOrUpdate<Supermarket.Application.Pos.Interfaces.IPosIntegrationService>(
        "pos-sales-inbox-sync",
        syncQueue,
        s => s.ProcessSalesInboxAsync(default),
        "*/30 * * * *",
        new RecurringJobOptions());
    RecurringJob.AddOrUpdate<Supermarket.Application.Inventory.Interfaces.IInventoryService>(
        "slow-moving-alerts-global",
        syncQueue,
        s => s.CreateSlowMovingStockAlertsAsync(14, null, default),
        Cron.Daily,
        new RecurringJobOptions());
    RecurringJob.RemoveIfExists("owner-inventory-alerts");
    var australiaEastern = AustraliaEasternTime.Zone;
    var eastern = new RecurringJobOptions { TimeZone = australiaEastern };
    RecurringJob.AddOrUpdate<Supermarket.Application.Inventory.Interfaces.IInventoryService>(
        "owner-analytics-digest-morning",
        syncQueue,
        s => s.ProcessOwnerInventoryAlertsAsync(null, default),
        "0 6 * * *",
        eastern);
    RecurringJob.AddOrUpdate<Supermarket.Application.Inventory.Interfaces.IInventoryService>(
        "owner-analytics-digest-evening",
        syncQueue,
        s => s.ProcessOwnerInventoryAlertsAsync(null, default),
        "0 21 * * *",
        eastern);
    RecurringJob.AddOrUpdate<Supermarket.Application.Comms.Interfaces.IOwnerEndOfDayEmailService>(
        "owner-end-of-day-email",
        syncQueue,
        s => s.SendDueEmailsAsync(null, default),
        "30 21 * * *",
        eastern);
    RecurringJob.AddOrUpdate<Supermarket.Application.Notifications.Interfaces.ICustomerDealReminderService>(
        "customer-deal-reminder-morning",
        syncQueue,
        s => s.SendMorningAsync(default),
        "0 11 * * *",
        eastern);
    RecurringJob.AddOrUpdate<Supermarket.Application.Notifications.Interfaces.ICustomerDealReminderService>(
        "customer-deal-reminder-afternoon",
        syncQueue,
        s => s.SendAfternoonAsync(default),
        "0 15 * * *",
        eastern);
    RecurringJob.AddOrUpdate<Supermarket.Application.Notifications.Interfaces.ICustomerDealReminderService>(
        "customer-deal-reminder-evening",
        syncQueue,
        s => s.SendEveningAsync(default),
        "30 18 * * *",
        eastern);
    // A full catalog sync takes several minutes on Basic App Service. Running it too often
    // saturates the only worker and makes customer/owner API calls hang or time out.
    RecurringJob.AddOrUpdate<WooCommerceSyncJobs>(
        "woocommerce-catalog-sync",
        syncQueue,
        j => j.SyncCatalogForAllStoresAsync(default),
        "0 * * * *",
        new RecurringJobOptions());
    RecurringJob.AddOrUpdate<Supermarket.Application.WooCommerce.Interfaces.IWooCommerceIntegrationService>(
        "woocommerce-order-sync",
        syncQueue,
        s => s.SyncAllActiveStoreOrdersAsync(default),
        "15,45 * * * *",
        new RecurringJobOptions());
}

static async Task SeedMasterAdminsAsync(WebApplication app)
{
    var adminSeeds = app.Configuration
        .GetSection("AdminSeeds")
        .Get<List<AdminSeedAccount>>()
        ?? [];

    if (adminSeeds.Count == 0)
        return;

    using var scope = app.Services.CreateScope();
    var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
    var hasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher>();

    await db.Database.MigrateAsync();

    var validSeeds = adminSeeds
        .Where(a => !string.IsNullOrWhiteSpace(a.Email) && !string.IsNullOrWhiteSpace(a.Password))
        .Select(a => new
        {
            Email = a.Email.Trim().ToLowerInvariant(),
            Password = a.Password,
            FullName = string.IsNullOrWhiteSpace(a.FullName) ? "Master Admin" : a.FullName.Trim()
        })
        .DistinctBy(a => a.Email)
        .ToList();

    if (validSeeds.Count == 0)
        return;

    var allowedEmails = validSeeds.Select(x => x.Email).ToHashSet(StringComparer.OrdinalIgnoreCase);

    foreach (var seed in validSeeds)
    {
        var user = await db.Users.FirstOrDefaultAsync(u => u.Email == seed.Email);
        if (user is null)
        {
            db.Users.Add(new User
            {
                Email = seed.Email,
                PasswordHash = hasher.HashPassword(seed.Password),
                FullName = seed.FullName,
                Role = UserRole.Admin,
                IsActive = true
            });
            continue;
        }

        user.PasswordHash = hasher.HashPassword(seed.Password);
        user.FullName = seed.FullName;
        user.Role = UserRole.Admin;
        user.IsActive = true;
    }

    // Hard lock: only configured seed emails remain Admin.
    var otherAdmins = await db.Users
        .Where(u => u.Role == UserRole.Admin && !allowedEmails.Contains(u.Email))
        .ToListAsync();

    foreach (var user in otherAdmins)
        user.Role = UserRole.Owner;

    await db.SaveChangesAsync();
}

static async Task SeedBillingExemptOwnersAsync(WebApplication app)
{
    var seeds = app.Configuration
        .GetSection("BillingExemptOwnerSeeds")
        .Get<List<BillingExemptOwnerSeedAccount>>()
        ?? [];

    if (seeds.Count == 0)
        return;

    using var scope = app.Services.CreateScope();
    var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
    var hasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher>();

    await db.Database.MigrateAsync();

    foreach (var seed in seeds
        .Where(a => !string.IsNullOrWhiteSpace(a.Email) && !string.IsNullOrWhiteSpace(a.Password))
        .Select(a => new
        {
            Email = a.Email.Trim().ToLowerInvariant(),
            Password = a.Password,
            FullName = string.IsNullOrWhiteSpace(a.FullName) ? "QA Tester" : a.FullName.Trim(),
            StoreName = string.IsNullOrWhiteSpace(a.StoreName) ? "Test Store" : a.StoreName.Trim(),
            Plan = string.IsNullOrWhiteSpace(a.Plan) ? "FullManager" : a.Plan.Trim(),
        })
        .DistinctBy(a => a.Email))
    {
        var user = await db.Users.FirstOrDefaultAsync(u => u.Email == seed.Email);
        if (user is null)
        {
            user = new User
            {
                Email = seed.Email,
                PasswordHash = hasher.HashPassword(seed.Password),
                FullName = seed.FullName,
                Role = UserRole.Owner,
                IsActive = true,
                BillingExempt = true,
                BillingExemptPlan = seed.Plan,
            };
            db.Users.Add(user);
            await db.SaveChangesAsync();
        }
        else
        {
            user.PasswordHash = hasher.HashPassword(seed.Password);
            user.FullName = seed.FullName;
            user.IsActive = true;
            user.BillingExempt = true;
            user.BillingExemptPlan = seed.Plan;
            if (user.Role != UserRole.Admin)
                user.Role = UserRole.Owner;
        }

        var hasStore = await db.Stores.AnyAsync(s => s.OwnerId == user.Id && s.IsActive);
        if (!hasStore)
        {
            db.Stores.Add(new Store
            {
                OwnerId = user.Id,
                Name = seed.StoreName,
                City = "Melbourne",
                IsActive = true,
            });
        }

        await db.SaveChangesAsync();
    }
}

static async Task BootstrapWooCommerceAsync(WebApplication app)
{
    using var scope = app.Services.CreateScope();
    var woo = scope.ServiceProvider.GetRequiredService<Supermarket.Application.WooCommerce.Interfaces.IWooCommerceIntegrationService>();
    await woo.BootstrapFromConfigurationAsync();
}

file sealed class AdminSeedAccount
{
    public string Email { get; set; } = string.Empty;
    public string Password { get; set; } = string.Empty;
    public string FullName { get; set; } = string.Empty;
}

file sealed class BillingExemptOwnerSeedAccount
{
    public string Email { get; set; } = string.Empty;
    public string Password { get; set; } = string.Empty;
    public string FullName { get; set; } = string.Empty;
    public string StoreName { get; set; } = string.Empty;
    /// <summary>Presence or FullManager (default FullManager).</summary>
    public string Plan { get; set; } = "FullManager";
}
