using Supermarket.Application.Wallet.Models;

namespace Supermarket.Application.Wallet.Interfaces;

public interface ICustomerWalletService
{
    Task<CustomerWalletDto> GetMineAsync(CancellationToken cancellationToken = default);

    Task<decimal> GetBalanceAsync(Guid customerId, CancellationToken cancellationToken = default);

    /// <summary>Debit up to requested amount; returns amount actually applied.</summary>
    Task<decimal> DebitAsync(
        Guid customerId,
        decimal amount,
        string reason,
        Guid? orderId,
        CancellationToken cancellationToken = default);

    Task CreditAsync(
        Guid customerId,
        decimal amount,
        string reason,
        Guid? orderId,
        CancellationToken cancellationToken = default);
}