using System.Globalization;
using System.Text;

namespace Supermarket.Infrastructure.Comms;

internal static class OwnerEndOfDayEmail
{
    public const int LineLimit = 15;

    public sealed record CompletedOrder(string ShortId, string Fulfillment, decimal TotalAmount);

    public sealed record StockLine(string ProductName, int Quantity, string? SupplierName, string? InvoiceNumber);

    public sealed record AttentionLine(string Kind, string Detail);

    public static string BuildSubject(string storeName, DateOnly localDate) =>
        $"End of day — {storeName} — {localDate:ddd d MMM}";

    public static string BuildBody(
        string storeName,
        DateOnly localDate,
        IReadOnlyList<CompletedOrder> completedOrders,
        IReadOnlyList<StockLine> stockReceived,
        IReadOnlyList<AttentionLine> attention)
    {
        var sb = new StringBuilder();
        sb.AppendLine($"End of day for {storeName}");
        sb.AppendLine(localDate.ToString("dddd d MMMM yyyy", CultureInfo.GetCultureInfo("en-AU")));
        sb.AppendLine();

        sb.AppendLine($"Orders completed today: {completedOrders.Count}");
        AppendCapped(sb, completedOrders, order =>
            $"• #{order.ShortId} — {order.Fulfillment} — A${order.TotalAmount:0.00}");
        sb.AppendLine();

        var units = stockReceived.Sum(line => line.Quantity);
        sb.AppendLine(stockReceived.Count == 0
            ? "Stock received today: none"
            : $"Stock received today: {units} units on {stockReceived.Count} line{(stockReceived.Count == 1 ? "" : "s")}");
        AppendCapped(sb, stockReceived, line =>
        {
            var supplier = string.IsNullOrWhiteSpace(line.SupplierName) ? "" : $" — {line.SupplierName.Trim()}";
            var invoice = string.IsNullOrWhiteSpace(line.InvoiceNumber) ? "" : $" ({line.InvoiceNumber.Trim()})";
            return $"• {line.ProductName} × {line.Quantity}{supplier}{invoice}";
        });
        sb.AppendLine();

        sb.AppendLine(attention.Count == 0
            ? "Needs attention tomorrow: nothing flagged"
            : $"Needs attention tomorrow: {attention.Count}");
        AppendCapped(sb, attention, line => $"• {line.Kind}: {line.Detail}");
        sb.AppendLine();
        sb.AppendLine("Open the manager: https://manager.nowastemart.com");
        return sb.ToString().TrimEnd();
    }

    private static void AppendCapped<T>(StringBuilder sb, IReadOnlyList<T> items, Func<T, string> format)
    {
        if (items.Count == 0)
        {
            sb.AppendLine("• None");
            return;
        }

        foreach (var item in items.Take(LineLimit))
            sb.AppendLine(format(item));

        var remaining = items.Count - LineLimit;
        if (remaining > 0)
            sb.AppendLine($"• …and {remaining} more");
    }
}
