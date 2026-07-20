namespace Supermarket.Domain.Enums;

public enum NotificationType
{
    ExpiryAlert = 0,
    LowStock = 1,
    DiscountApplied = 2,
    OrderUpdate = 3,
    System = 4,
    SlowMovingStock = 5,
    SalesCampaign = 6,
    PickupVisit = 7,
    ShelfVacancyRisk = 8,
    CustomerEnquiry = 9
}