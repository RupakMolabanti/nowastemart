using Supermarket.Application.Enquiries.Models;
using Supermarket.Domain.Enums;

namespace Supermarket.Application.Enquiries.Interfaces;

public interface IStoreEnquiryService
{
    Task<StoreEnquiryDto> CreateAsync(CreateEnquiryRequest request, CancellationToken cancellationToken = default);
    Task<IReadOnlyList<StoreEnquiryDto>> ListMineAsync(CancellationToken cancellationToken = default);
    Task<StoreEnquiryDto> GetMineAsync(Guid enquiryId, CancellationToken cancellationToken = default);

    Task<IReadOnlyList<StoreEnquiryDto>> ListForStoreAsync(
        Guid storeId,
        EnquiryStatus? status = null,
        CancellationToken cancellationToken = default);

    Task<IReadOnlyList<Guid>> ListIdsForStoreAsync(
        Guid storeId,
        CancellationToken cancellationToken = default);

    Task<int> CountOpenForStoreAsync(
        Guid storeId,
        CancellationToken cancellationToken = default);

    Task<StoreEnquiryDto> ReplyAsync(
        Guid enquiryId,
        ReplyEnquiryRequest request,
        CancellationToken cancellationToken = default);

    Task<StoreEnquiryDto> CustomerFollowUpAsync(
        Guid enquiryId,
        CustomerFollowUpRequest request,
        CancellationToken cancellationToken = default);

    Task<StoreEnquiryDto> CloseAsync(Guid enquiryId, CancellationToken cancellationToken = default);
}
