namespace Supermarket.Application.Inventory.Interfaces;

public interface IInvoiceUsageService
{
    const int MonthlyLimit = 30;

    Task<InvoiceUsageStatus> GetUsageAsync(Guid storeId, CancellationToken cancellationToken = default);

    /// <summary>Throws when this store has no invoice reads left this month. Does not use a credit.</summary>
    Task EnsureAvailableAsync(Guid storeId, CancellationToken cancellationToken = default);

    /// <summary>
    /// Increments the store's monthly invoice-read counter. Throws when the limit is reached.
    /// </summary>
    Task<InvoiceUsageStatus> TryConsumeAsync(Guid storeId, CancellationToken cancellationToken = default);
}

public sealed record InvoiceUsageStatus(
    int Used,
    int Limit,
    int Remaining,
    int PeriodYearMonth);