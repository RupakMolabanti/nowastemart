using System.Collections.Generic;
using Supermarket.Application.Inventory.Models;

namespace Supermarket.Application.Inventory.Interfaces;

public interface IInventoryService
{
    Task<InventoryUploadResult> UploadAsync(Stream fileStream, string fileName, CancellationToken cancellationToken = default);
    Task<int> ApplyDiscountsAsync(CancellationToken cancellationToken = default);

    Task<int> CreateExpiryAlertsAsync(List<Guid>? storeIds = null, CancellationToken cancellationToken = default);

    Task<int> CreateLowStockAlertsAsync(List<Guid>? storeIds = null, CancellationToken cancellationToken = default);

    Task<OwnerInventoryAlertResult> ProcessOwnerInventoryAlertsAsync(List<Guid>? storeIds = null, CancellationToken cancellationToken = default);

    Task OverrideDiscountAsync(DiscountOverrideRequest request, CancellationToken cancellationToken = default);

    Task<SetProductDealResult> SetProductDealAsync(SetProductDealRequest request, CancellationToken cancellationToken = default);

    Task MarkDamagedAsync(MarkDamagedRequest request, CancellationToken cancellationToken = default);

    Task<int> CreateSlowMovingStockAlertsAsync(int lookbackDays = 14, List<Guid>? storeIds = null, CancellationToken cancellationToken = default);

    Task<int> CreateShelfVacancyAlertsAsync(List<Guid>? storeIds = null, CancellationToken cancellationToken = default);

    Task<SlowMovingReportResponse> GetSlowMovingReportAsync(Guid storeId, int lookbackDays = 14, CancellationToken cancellationToken = default);

    Task<OwnerOperationsOverviewDto> GetOperationsOverviewAsync(CancellationToken cancellationToken = default);

    Task<IReadOnlyList<PendingExpiryItemDto>> GetPendingExpiryAsync(Guid storeId, CancellationToken cancellationToken = default);

    Task<SetExpiryResult> SetExpiryBySkuAsync(SetExpiryBySkuRequest request, CancellationToken cancellationToken = default);

    Task<SetExpiryResult> SetExpiryByBarcodeAsync(SetExpiryByBarcodeRequest request, CancellationToken cancellationToken = default);

    Task<ReceiveStockResult> ReceiveStockByBarcodeAsync(
        ReceiveStockByBarcodeRequest request,
        CancellationToken cancellationToken = default);

    Task<ReceiveStockBatchResult> ReceiveStockBatchAsync(
        ReceiveStockBatchRequest request,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// Writes StockReceipts (and optional catalog products) for supplier suggestions without changing on-hand qty.
    /// </summary>
    Task<ImportBuyHistoryBatchResult> ImportBuyHistoryBatchAsync(
        ImportBuyHistoryBatchRequest request,
        CancellationToken cancellationToken = default);

    /// <summary>Dev/testing — assign varied expiry dates in DB only (not pushed to POS/WC).</summary>
    Task<SeedTestExpiryResult> SeedTestExpiryDatesAsync(Guid storeId, CancellationToken cancellationToken = default);

    Task<ClearExpiryDataResult> ClearExpiryDataAsync(Guid? storeId = null, CancellationToken cancellationToken = default);
}
