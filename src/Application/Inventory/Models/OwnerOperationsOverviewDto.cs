namespace Supermarket.Application.Inventory.Models;

public sealed record OwnerOperationsOverviewDto(
    int SlowMovingSkuCount,
    int UnreadSlowMovingAlerts,
    int ExpiringWithinTwoWeeksCount,
    int PendingExpiryCount,
    bool SlowMovingJobScheduled,
    int UnreadExpiryAlerts,
    int UnreadLowStockAlerts,
    int UnreadShelfVacancyAlerts,
    int OpenTodoCount,
    int ScheduledPickupCount,
    /// <summary>Estimated AUD kept from waste: near-expiry lots sold after expiry alerts (last 30 days).</summary>
    decimal ExpiryWasteAvoidedAudLast30Days = 0m,
    /// <summary>Units sold that counted toward expiry waste avoided (last 30 days).</summary>
    int ExpiryAlertSavedUnitsLast30Days = 0,
    /// <summary>Customer discount dollars on those near-expiry sales (last 30 days).</summary>
    decimal ExpiryCustomerDiscountAudLast30Days = 0m,
    /// <summary>Low-stock products with same-brand / cheaper restock suggestions.</summary>
    IReadOnlyList<LowStockRestockSuggestionDto>? LowStockRestockSuggestions = null);
