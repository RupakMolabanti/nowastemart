using System.Globalization;

namespace Supermarket.Infrastructure.Notifications;

internal enum DealReminderSlot
{
    Morning,
    Afternoon,
    Evening
}

internal static class CustomerDealReminderCopy
{
    public static (string Title, string Message) ForDeal(
        Guid customerId,
        DateOnly localDate,
        DealReminderSlot slot,
        string productName,
        decimal price,
        decimal discountPercent)
    {
        var name = ShortName(productName);
        var priceText = price.ToString("C", CultureInfo.GetCultureInfo("en-AU"));
        var percent = Math.Max(1, (int)Math.Round(discountPercent, MidpointRounding.AwayFromZero));
        var templates = new (string Title, string Message)[]
        {
            ("Deal drop", $"{name}, now {priceText}."),
            ("A price just dropped", $"{percent}% off {name}."),
            ("A small price plot twist", $"{name} called. It wants a spot in your basket."),
            ("Shelf news", $"{name} is {percent}% off. The rotis are already excited.")
        };
        return templates[Pick(customerId, localDate, slot, templates.Length)];
    }

    public static (string Title, string Message) ForCart(
        Guid customerId,
        DateOnly localDate,
        string productName,
        int itemCount)
    {
        var name = ShortName(productName);
        var templates = itemCount > 1
            ? new (string Title, string Message)[]
            {
                ("Still in your cart", $"{itemCount} items are waiting. They packed their bags. You haven't."),
                ("Your cart called", $"{name} is still in there, politely."),
                ("Cart check", $"{itemCount} items packed their bags. Checkout is the easy part.")
            }
            : new (string Title, string Message)[]
            {
                ("Still in your cart", $"Your cart is holding {name}. It's getting lonely in there."),
                ("Your cart called", $"Still thinking about {name}? It's waiting, politely."),
                ("One item, zero rush", $"{name} is still in your cart. No pressure. A little pressure.")
            };
        return templates[Pick(customerId, localDate, DealReminderSlot.Afternoon, templates.Length)];
    }

    public static (string Title, string Message) ForList(
        Guid customerId,
        DateOnly localDate,
        string itemName)
    {
        var name = ShortName(itemName);
        var templates = new (string Title, string Message)[]
        {
            ("Your list remembered", $"{name} is still on your list. Dinner can stop negotiating."),
            ("Fridge memo", $"Your list says {name}. The fridge agrees."),
            ("List check", $"{name} is waiting on your list. A rare collaboration.")
        };
        return templates[Pick(customerId, localDate, DealReminderSlot.Evening, templates.Length)];
    }

    private static int Pick(Guid customerId, DateOnly localDate, DealReminderSlot slot, int count)
    {
        var hash = HashCode.Combine(customerId, localDate.DayNumber, (int)slot);
        return Math.Abs(hash == int.MinValue ? 0 : hash) % count;
    }

    private static string ShortName(string name)
    {
        var trimmed = (name ?? string.Empty).Trim();
        if (trimmed.Length == 0)
            return "that item";
        return trimmed.Length <= 42 ? trimmed : trimmed[..39].TrimEnd() + "…";
    }
}
