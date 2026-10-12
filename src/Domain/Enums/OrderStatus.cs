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
    Returned = 7,
    /// <summary>Owner could not fulfill (stock/delivery) — customer credited at this store.</summary>
    Unavailable = 8,
    /// <summary>Customer submitted a photo return request awaiting manager review.</summary>
    ReturnRequested = 9,
    /// <summary>Delivery has reached the customer and is waiting to be handed over.</summary>
    Arrived = 10,
}