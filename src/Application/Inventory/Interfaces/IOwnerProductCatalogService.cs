using Supermarket.Application.Inventory.Models;

namespace Supermarket.Application.Inventory.Interfaces;

public interface IOwnerProductCatalogService
{
    Task<OwnerProductListResponse> ListProductsAsync(
        Guid storeId,
        string? search,
        int page,
        int pageSize,
        bool clearanceOnly = false,
        bool outOfStockOnly = false,
        bool inStockOnly = false,
        bool dealsOnly = false,
        bool missingImageOnly = false,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// Hierarchical grocery taxonomy plus any custom categories already used on store products.
    /// </summary>
    Task<ProductCategoriesResponse> ListCategoriesAsync(
        Guid storeId,
        CancellationToken cancellationToken = default);

    Task<OwnerProductDto?> GetProductAsync(
        Guid storeId,
        Guid productId,
        CancellationToken cancellationToken = default);

    Task<OwnerProductDto?> GetProductByBarcodeAsync(
        Guid storeId,
        string barcode,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// Resolves a product by barcode, SKU, or POS stock code (same rules as POS import).
    /// </summary>
    Task<OwnerProductDto?> GetProductByScanCodeAsync(
        Guid storeId,
        string code,
        CancellationToken cancellationToken = default);

    Task<OwnerProductDto> CreateProductFromBarcodeAsync(
        CreateProductFromBarcodeRequest request,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// Presence-friendly catalog entry: product list item with simple in/out-of-stock (default in stock).
    /// </summary>
    Task<OwnerProductDto> CreateSimpleCatalogProductAsync(
        CreateSimpleCatalogProductRequest request,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// Marks a product in stock (catalog qty) or out of stock without Idealpos lot receiving.
    /// </summary>
    Task<OwnerProductDto> SetProductAvailabilityAsync(
        Guid storeId,
        Guid productId,
        bool isInStock,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// Updates catalog category, on-hand quantity, and/or customer display name for a store product.
    /// </summary>
    Task<OwnerProductDto> UpdateProductAsync(
        Guid storeId,
        Guid productId,
        string? category,
        int? quantity,
        string? displayName = null,
        CancellationToken cancellationToken = default);

    Task<IReadOnlyList<OwnerProductDto>> FindSimilarProductsAsync(
        Guid storeId,
        string nameHint,
        int maxResults = 5,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// Finds an existing catalog product (without barcode) by name to recover SKU and other fields.
    /// </summary>
    Task<OwnerProductDto?> FindProductByNameAsync(
        Guid storeId,
        string nameHint,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// Import or update catalog items using barcode and name (price applied only for new products; stock unchanged).
    /// Supports Idealpos stock listing exports (.xls/.xlsx) and simple CSV files.
    /// </summary>
    Task<BarcodeCatalogImportResult> ImportBarcodeCatalogAsync(
        Guid storeId,
        Stream fileStream,
        string fileName,
        CancellationToken cancellationToken = default);

    Task<StockCodeMappingResult> ApplyStockCodeMappingAsync(
        ApplyStockCodeMappingRequest request,
        CancellationToken cancellationToken = default);

    Task<StockCodeMappingResult> ImportStockCodeMappingFileAsync(
        Guid storeId,
        Stream fileStream,
        string fileName,
        CancellationToken cancellationToken = default);

    Task<CatalogDuplicateMergeResult> MergeDuplicateProductsAsync(
        Guid storeId,
        CancellationToken cancellationToken = default);

    /// <summary>Sets or replaces the product image URL after an upload.</summary>
    Task<OwnerProductDto> SetProductImageAsync(
        Guid storeId,
        Guid productId,
        string imageUrl,
        CancellationToken cancellationToken = default);
}
