using Supermarket.Domain.Entities;
using Supermarket.Domain.Enums;

namespace Supermarket.Infrastructure.Notifications;

public static class CustomerOrderNotificationCopy
{
    public static (string Title, string Message) ForStatus(Order order, string storeName, string? notes)
    {
        var cancelledByCustomer = order.Status == OrderStatus.Cancelled &&
            !string.IsNullOrWhiteSpace(notes) &&
            notes.Contains("customer", StringComparison.OrdinalIgnoreCase);

        return order.Status switch
        {
            OrderStatus.Placed => (
                "Order placed",
                $"We received your order from {storeName}."),
            OrderStatus.Confirmed => (
                "Store accepted",
                $"{storeName} accepted your order."),
            OrderStatus.Cancelled when cancelledByCustomer => (
                "Order cancelled",
                !string.IsNullOrWhiteSpace(notes) && notes.Contains("store credit", StringComparison.OrdinalIgnoreCase)
                    ? notes
                    : $"Your order from {storeName} was cancelled."),
            OrderStatus.Cancelled => (
                "Order rejected",
                $"{storeName} could not fulfil your order."),
            OrderStatus.Processing => (
                "Packing",
                $"{storeName} is packing your order."),
            OrderStatus.ReadyForPickup => (
                "Order ready",
                $"Your order from {storeName} is ready to collect."),
            OrderStatus.OutForDelivery => (
                "On the way",
                $"Your order from {storeName} is on the way."),
            OrderStatus.Arrived => (
                "Arrived",
                $"Your delivery from {storeName} has arrived."),
            OrderStatus.Delivered => (
                "Delivered",
                $"Your order from {storeName} has been delivered."),
            OrderStatus.Unavailable => (
                "Order unavailable",
                string.IsNullOrWhiteSpace(notes)
                    ? $"{storeName} could not fulfil your order. Store credit was added to your wallet for this shop."
                    : notes),
            _ => (
                "Order update",
                $"Your order from {storeName} is now {order.Status}.")
        };
    }

    public static (string Title, string Message) ForPayment(Order order, string storeName) =>
        ("Order placed",
            $"Payment received. {storeName} has your order.");
}
