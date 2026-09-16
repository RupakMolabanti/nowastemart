using Supermarket.Application.Wallet.Models;

namespace Supermarket.Application.Wallet.Interfaces;

public interface ICustomerWalletService
{
    Task<CustomerWalletDto> GetMineAsync(Guid? storeId = null, CancellationToken cancellationToken = default);

    Task<decimal> GetBalanceAsync(Guid customerId, Guid storeId, CancellationToken cancellationToken = default);

    /// <summary>Debit up to requested amount; returns amount actually applied.</summary>
    Task<decimal> DebitAsync(
        Guid customerId,
        Guid storeId,
        decimal amount,
        string reason,
        Guid? orderId,
        CancellationToken cancellationToken = default);

    Task CreditAsync(
        Guid customerId,
        Guid storeId,
        decimal amount,
        string reason,
        Guid? orderId,
        CancellationToken cancellationToken = default);

    Task<IReadOnlyList<StoreCustomerCreditDto>> ListStoreCreditsAsync(
        Guid storeId,
        CancellationToken cancellationToken = default);
}
