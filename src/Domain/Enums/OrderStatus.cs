namespace Supermarket.Domain.Enums;

public enum OrderStatus
{
    Placed = 0,
    Processing = 1,
    ReadyForPickup = 2,
    OutForDelivery = 3,
    Delivered = 4,
    Cancelled = 5,
    Confirmed = 6,
    Returned = 7
}