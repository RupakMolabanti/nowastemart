using Supermarket.Application.Customer.Models;

namespace Supermarket.Application.Customer.Interfaces;

public interface ICustomerAddressService
{
    Task<IReadOnlyList<CustomerAddressDto>> ListAsync(CancellationToken cancellationToken = default);
    Task<CustomerAddressDto> CreateAsync(UpsertCustomerAddressRequest request, CancellationToken cancellationToken = default);
    Task<CustomerAddressDto> UpdateAsync(Guid addressId, UpsertCustomerAddressRequest request, CancellationToken cancellationToken = default);
    Task DeleteAsync(Guid addressId, CancellationToken cancellationToken = default);
}
