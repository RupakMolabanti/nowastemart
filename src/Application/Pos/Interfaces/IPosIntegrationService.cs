using Supermarket.Application.Pos.Models;

namespace Supermarket.Application.Pos.Interfaces;

public interface IPosIntegrationService
{
    Task<PosSalesUploadResult> ImportSalesCsvAsync(Guid storeId, Stream csvStream, CancellationToken cancellationToken = default);

    Task<PosSalesUploadResult> ImportOwnerSalesCsvBySkuAsync(
        Guid storeId,
        Stream csvStream,
        OwnerSalesCsvImportOptions options,
        CancellationToken cancellationToken = default);

    Task<PosSalesUploadResult> ImportSalesJsonAsync(Guid storeId, IReadOnlyList<PosSaleJsonRow> rows, CancellationToken cancellationToken = default);
    Task<PosInboxSyncResult> ProcessSalesInboxAsync(CancellationToken cancellationToken = default);
}
