namespace Supermarket.Application.Inventory.Models;

public sealed record OwnerInventoryAlertResult(
    int ExpiryAlertsCreated,
    int LowStockAlertsCreated,
    int ShelfVacancyAlertsCreated = 0,
    int StaleAlertsCleared = 0);
