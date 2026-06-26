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
    int ScheduledPickupCount);
