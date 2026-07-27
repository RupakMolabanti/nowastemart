using Supermarket.Application.Leads.Models;

namespace Supermarket.Application.Leads.Interfaces;

public interface IOwnerJoinLeadService
{
    Task<OwnerJoinLeadResponse> SubmitAsync(
        OwnerJoinLeadRequest request,
        CancellationToken cancellationToken = default);
}