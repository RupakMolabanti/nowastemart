using Microsoft.EntityFrameworkCore;
using Supermarket.Application.Auth.Interfaces;
using Supermarket.Application.Common;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Application.Inventory;
using Supermarket.Application.Inventory.Interfaces;
using Supermarket.Application.Inventory.Models;
using Supermarket.Domain.Entities;
using Supermarket.Domain.Enums;

namespace Supermarket.Infrastructure.Inventory;

public sealed class OwnerProductCatalogService : IOwnerProductCatalogService
{
    private readonly IApplicationDbContext _db;
    private readonly IStoreScopeService _storeScope;

    public OwnerProductCatalogService(IApplicationDbContext db, IStoreScopeService storeScope)
    {
        _db = db;
        _storeScope = storeScope;
    }

    public async Task<OwnerProductListResponse> ListProductsAsync(
        Guid storeId,
        string? search,
        int page,
        int pageSize,
        bool clearanceOnly = false,
        bool outOfStockOnly = false,
        bool inStockOnly = false,
        bool dealsOnly = false,
        CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);

        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);
        var skip = (page - 1) * pageSize;

        var query = _db.Products.AsNoTracking()
            .Where(p => p.StoreId == storeId && p.IsActive);

        query = ApplySearchFilter(query, search);

        // Imperfect Sale: default list is damaged stock only; typing a search searches the full catalog.
        if (clearanceOnly && string.IsNullOrWhiteSpace(search))
        {
            query = query.Where(p =>
                p.InventoryItems.Any(i => i.IsDamaged && i.Quantity > i.ReservedQuantity));
        }

        if (dealsOnly)
        {
            query = query.Where(p =>
                p.InventoryItems.Any(i => i.DiscountPercent > 0));
        }

        if (inStockOnly && !outOfStockOnly)
        {
            query = query.Where(p =>
                p.InventoryItems.Sum(i => i.Quantity - i.ReservedQuantity) > 0);
        }
        else if (outOfStockOnly)
        {
            query = query.Where(p =>
                p.InventoryItems.Sum(i => i.Quantity - i.ReservedQuantity) <= 0);
        }

        var totalCount = await query.CountAsync(cancellationToken);

        var ordered = dealsOnly
            ? query.OrderByDescending(p => p.InventoryItems.Max(i => (decimal?)i.DiscountPercent) ?? 0m)
                .ThenBy(p => p.Name)
            : query.OrderBy(p => p.Name);

        var rows = await ordered
            .Skip(skip)
            .Take(pageSize)
            .Select(p => new
            {
                p.Id,
                p.Sku,
                p.StockCode,
                p.Barcode,
                p.Name,
                p.Category,
                p.UnitPrice,
                p.ImageUrl,
                StockOnHand = p.InventoryItems.Sum(i => i.Quantity - i.ReservedQuantity),
                MaxDiscountPercent = p.InventoryItems.Any()
                    ? p.InventoryItems.Max(i => i.DiscountPercent)
                    : 0m,
                NearestExpiry = p.InventoryItems.Any()
                    ? p.InventoryItems.Min(i => (DateOnly?)i.ExpiryDate)
                    : null,
                NeedsOwnerExpiry = p.InventoryItems.Any(i => i.NeedsOwnerExpiry && i.Quantity > 0)
            })
            .ToListAsync(cancellationToken);

        var items = await EnrichStockCodesAsync(storeId, rows.Select(r => new OwnerProductDto(
            r.Id,
            r.Sku,
            r.StockCode,
            r.Barcode,
            r.Name,
            r.Category,
            r.UnitPrice,
            r.ImageUrl,
            r.StockOnHand,
            r.MaxDiscountPercent,
            r.NearestExpiry,
            r.NeedsOwnerExpiry,
            r.StockOnHand > 0)).ToList(), cancellationToken);

        return new OwnerProductListResponse(storeId, page, pageSize, totalCount, items);
    }

    public async Task<ProductCategoriesResponse> ListCategoriesAsync(
        Guid storeId,
        CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);

        var raw = await _db.Products.AsNoTracking()
            .Where(p => p.StoreId == storeId && p.IsActive && p.Category != null && p.Category != "")
            .Select(p => p.Category!)
            .ToListAsync(cancellationToken);

        var groups = CatalogCategoryTaxonomy.Groups
            .Select(g => new ProductCategoryGroupDto(g.Name, g.Subcategories))
            .ToList();

        var known = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var g in CatalogCategoryTaxonomy.Groups)
        {
            known.Add(g.Name);
            foreach (var sub in g.Subcategories)
                known.Add(CatalogCategoryTaxonomy.Format(g.Name, sub));
            foreach (var sub in g.Subcategories)
                known.Add(sub);
        }

        var customSubs = new SortedSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var c in raw)
        {
            var trimmed = c.Trim();
            if (trimmed.Length == 0 || known.Contains(trimmed))
                continue;

            if (CatalogCategoryTaxonomy.TryParse(trimmed, out var parent, out var sub)
                && CatalogCategoryTaxonomy.Groups.Any(g =>
                    string.Equals(g.Name, parent, StringComparison.OrdinalIgnoreCase)))
            {
                // Custom subcategory under a known parent — fold into that group below.
                var matchIdx = groups.FindIndex(g =>
                    string.Equals(g.Name, parent, StringComparison.OrdinalIgnoreCase));
                if (matchIdx >= 0)
                {
                    var existing = groups[matchIdx].Subcategories.ToList();
                    if (!existing.Any(s => string.Equals(s, sub, StringComparison.OrdinalIgnoreCase)))
                    {
                        existing.Add(sub);
                        groups[matchIdx] = new ProductCategoryGroupDto(
                            groups[matchIdx].Name,
                            existing.OrderBy(s => s, StringComparer.OrdinalIgnoreCase).ToList());
                    }
                }
                continue;
            }

            customSubs.Add(trimmed);
        }

        if (customSubs.Count > 0)
        {
            groups.Add(new ProductCategoryGroupDto(
                "Other",
                customSubs.OrderBy(s => s, StringComparer.OrdinalIgnoreCase).ToList()));
        }

        return new ProductCategoriesResponse(groups);
    }

    public async Task<OwnerProductDto?> GetProductAsync(
        Guid storeId,
        Guid productId,
        CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);

        var row = await _db.Products.AsNoTracking()
            .Where(p => p.Id == productId && p.StoreId == storeId && p.IsActive)
            .Select(p => new
            {
                p.Id,
                p.Sku,
                p.StockCode,
                p.Barcode,
                p.Name,
                p.Category,
                p.UnitPrice,
                p.ImageUrl,
                StockOnHand = p.InventoryItems.Sum(i => i.Quantity - i.ReservedQuantity),
                MaxDiscountPercent = p.InventoryItems.Any()
                    ? p.InventoryItems.Max(i => i.DiscountPercent)
                    : 0m,
                NearestExpiry = p.InventoryItems.Any()
                    ? p.InventoryItems.Min(i => (DateOnly?)i.ExpiryDate)
                    : null,
                NeedsOwnerExpiry = p.InventoryItems.Any(i => i.NeedsOwnerExpiry && i.Quantity > 0)
            })
            .FirstOrDefaultAsync(cancellationToken);

        return row is null
            ? null
            : (await EnrichStockCodesAsync(storeId, [
                new OwnerProductDto(
                    row.Id,
                    row.Sku,
                    row.StockCode,
                    row.Barcode,
                    row.Name,
                    row.Category,
                    row.UnitPrice,
                    row.ImageUrl,
                    row.StockOnHand,
                    row.MaxDiscountPercent,
                    row.NearestExpiry,
                    row.NeedsOwnerExpiry,
                    row.StockOnHand > 0)
            ], cancellationToken)).FirstOrDefault();
    }

    public async Task<OwnerProductDto?> GetProductByBarcodeAsync(
        Guid storeId,
        string barcode,
        CancellationToken cancellationToken = default)
        => await GetProductByScanCodeAsync(storeId, barcode, cancellationToken);

    public async Task<OwnerProductDto?> GetProductByScanCodeAsync(
        Guid storeId,
        string code,
        CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);

        var trimmed = code?.Trim();
        if (string.IsNullOrWhiteSpace(trimmed))
            return null;

        var productEntities = await _db.Products.AsNoTracking()
            .Where(p => p.StoreId == storeId && p.IsActive
                && (p.Barcode != null || p.Sku != null || p.StockCode != null))
            .ToListAsync(cancellationToken);

        var (byBarcode, bySku, byStockCode, byNormalized) = ProductCodeResolver.BuildLookups(productEntities);
        if (!ProductCodeResolver.TryResolveFromLookups(trimmed, byBarcode, bySku, byStockCode, byNormalized, out var match))
            return null;

        return await GetProductAsync(storeId, match.Id, cancellationToken);
    }

    public async Task<OwnerProductDto> CreateProductFromBarcodeAsync(
        CreateProductFromBarcodeRequest request,
        CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(request.StoreId, cancellationToken);

        var barcode = BarcodeNormalizer.DigitsOnly(request.Barcode);
        if (barcode.Length < 8)
            throw new InvalidOperationException("Barcode must contain at least 8 digits.");

        var name = request.Name.Trim();
        if (name.Length == 0)
            throw new InvalidOperationException("Product name is required.");

        var existing = await GetProductByScanCodeAsync(request.StoreId, barcode, cancellationToken);
        if (existing is not null)
            return existing;

        var category = string.IsNullOrWhiteSpace(request.Category) ? "General" : request.Category.Trim();
        var sku = string.IsNullOrWhiteSpace(request.Sku) ? null : request.Sku.Trim();
        var quantity = Math.Max(0, request.QuantityToAdd);
        var expiryDate = request.ExpiryDate ?? DateOnly.FromDateTime(DateTime.UtcNow.AddDays(90));

        if (request.LinkToProductId is Guid linkId)
        {
            var linked = await _db.Products
                .FirstOrDefaultAsync(p => p.Id == linkId && p.StoreId == request.StoreId && p.IsActive, cancellationToken)
                ?? throw new InvalidOperationException("Product to link was not found.");

            await EnsureBarcodeNotUsedByOtherAsync(request.StoreId, barcode, linked.Id, cancellationToken);

            linked.Barcode = barcode;
            ProductCodeResolver.EnsureSku(linked, sku);
            ProductCodeResolver.EnsureStockCode(linked, request.StockCode);
            linked.UnitPrice = request.UnitPrice;
            if (!string.IsNullOrWhiteSpace(category))
                linked.Category = category;

            await AddOrIncrementInventoryAsync(
                linked,
                quantity,
                expiryDate,
                request.UnitPrice,
                request.UnitCostPrice,
                request.TaxType,
                request.ExpiryDate.HasValue,
                cancellationToken);
            await _db.SaveChangesAsync(cancellationToken);
            await RecordStockReceiptAsync(
                request.StoreId,
                linked.Id,
                request.SupplierName,
                request.InvoiceNumber,
                quantity,
                request.UnitCostPrice,
                expiryDate,
                "BARCODE-SCAN",
                cancellationToken);
            return (await GetProductAsync(request.StoreId, linked.Id, cancellationToken))!;
        }

        if (!string.IsNullOrWhiteSpace(sku))
        {
            var bySku = await _db.Products
                .FirstOrDefaultAsync(p => p.StoreId == request.StoreId && p.Sku == sku && p.IsActive, cancellationToken);

            if (bySku is not null && string.IsNullOrWhiteSpace(bySku.Barcode))
            {
                await EnsureBarcodeNotUsedByOtherAsync(request.StoreId, barcode, bySku.Id, cancellationToken);
                bySku.Barcode = barcode;
                bySku.UnitPrice = request.UnitPrice;
                ProductCodeResolver.EnsureSku(bySku, sku);
                ProductCodeResolver.EnsureStockCode(bySku, request.StockCode);

                await AddOrIncrementInventoryAsync(
                    bySku,
                    quantity,
                    expiryDate,
                    request.UnitPrice,
                    request.UnitCostPrice,
                    request.TaxType,
                    request.ExpiryDate.HasValue,
                    cancellationToken);
                await _db.SaveChangesAsync(cancellationToken);
                await RecordStockReceiptAsync(
                    request.StoreId,
                    bySku.Id,
                    request.SupplierName,
                    request.InvoiceNumber,
                    quantity,
                    request.UnitCostPrice,
                    expiryDate,
                    "BARCODE-SCAN",
                    cancellationToken);
                return (await GetProductAsync(request.StoreId, bySku.Id, cancellationToken))!;
            }
        }

        var storeProducts = await _db.Products
            .Where(p => p.StoreId == request.StoreId && p.IsActive)
            .ToListAsync(cancellationToken);
        var byExactName = CatalogDuplicateMerger.FindExactNameMatch(storeProducts, name);
        if (byExactName is not null && string.IsNullOrWhiteSpace(byExactName.Barcode))
        {
            await EnsureBarcodeNotUsedByOtherAsync(request.StoreId, barcode, byExactName.Id, cancellationToken);
            byExactName.Barcode = barcode;
            byExactName.UnitPrice = request.UnitPrice;
            ProductCodeResolver.EnsureSku(byExactName, sku);
            ProductCodeResolver.EnsureStockCode(byExactName, request.StockCode);
            if (!string.IsNullOrWhiteSpace(category))
                byExactName.Category = category;

            await AddOrIncrementInventoryAsync(
                byExactName,
                quantity,
                expiryDate,
                request.UnitPrice,
                request.UnitCostPrice,
                request.TaxType,
                request.ExpiryDate.HasValue,
                cancellationToken);
            await _db.SaveChangesAsync(cancellationToken);
            await RecordStockReceiptAsync(
                request.StoreId,
                byExactName.Id,
                request.SupplierName,
                request.InvoiceNumber,
                quantity,
                request.UnitCostPrice,
                expiryDate,
                "BARCODE-SCAN",
                cancellationToken);
            return (await GetProductAsync(request.StoreId, byExactName.Id, cancellationToken))!;
        }

        var product = new Product
        {
            StoreId = request.StoreId,
            Barcode = barcode,
            Sku = sku,
            Name = name,
            Category = category,
            UnitPrice = request.UnitPrice,
            IsActive = true
        };
        ProductCodeResolver.EnsureSku(product, sku);
        ProductCodeResolver.EnsureStockCode(product, request.StockCode);

        _db.Products.Add(product);

        var discount = quantity > 0 && request.ExpiryDate.HasValue
            ? ResolveDiscount(expiryDate)
            : 0m;

        _db.Inventory.Add(new InventoryItem
        {
            Product = product,
            Quantity = quantity,
            LastReportedStockQuantity = quantity,
            ReservedQuantity = 0,
            ExpiryDate = expiryDate,
            LotNumber = "BARCODE-SCAN",
            DiscountPercent = discount,
            DiscountedUnitPrice = request.UnitPrice * (1m - discount / 100m),
            NeedsOwnerExpiry = !request.ExpiryDate.HasValue,
            IsManualExpiryOverride = request.ExpiryDate.HasValue,
            IsManualDiscountOverride = false,
            UnitCostPrice = request.UnitCostPrice,
            TaxType = request.TaxType
        });

        await _db.SaveChangesAsync(cancellationToken);
        await RecordStockReceiptAsync(
            request.StoreId,
            product.Id,
            request.SupplierName,
            request.InvoiceNumber,
            quantity,
            request.UnitCostPrice,
            expiryDate,
            "BARCODE-SCAN",
            cancellationToken);

        return (await GetProductAsync(request.StoreId, product.Id, cancellationToken))!;
    }

    public async Task<OwnerProductDto> CreateSimpleCatalogProductAsync(
        CreateSimpleCatalogProductRequest request,
        CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(request.StoreId, cancellationToken);

        var name = request.Name.Trim();
        if (name.Length == 0)
            throw new InvalidOperationException("Product name is required.");

        var category = string.IsNullOrWhiteSpace(request.Category) ? "General" : request.Category.Trim();
        string? barcode = null;
        if (!string.IsNullOrWhiteSpace(request.Barcode))
        {
            barcode = BarcodeNormalizer.DigitsOnly(request.Barcode);
            if (barcode.Length > 0 && barcode.Length < 8)
                throw new InvalidOperationException("Barcode must contain at least 8 digits.");
            if (barcode.Length == 0)
                barcode = null;
            else
            {
                var existing = await GetProductByScanCodeAsync(request.StoreId, barcode, cancellationToken);
                if (existing is not null)
                    throw new InvalidOperationException("A product with this barcode already exists.");
            }
        }

        var product = new Product
        {
            StoreId = request.StoreId,
            Barcode = barcode,
            Name = name,
            Category = category,
            UnitPrice = Math.Max(0, request.UnitPrice),
            IsActive = true
        };
        ProductCodeResolver.EnsureSku(product, null);
        ProductCodeResolver.EnsureStockCode(product, null);
        _db.Products.Add(product);

        var qty = request.IsInStock ? 1 : 0;
        _db.Inventory.Add(CreatePresenceCatalogLot(product, qty, product.UnitPrice));

        await _db.SaveChangesAsync(cancellationToken);
        return (await GetProductAsync(request.StoreId, product.Id, cancellationToken))!;
    }

    public async Task<OwnerProductDto> SetProductAvailabilityAsync(
        Guid storeId,
        Guid productId,
        bool isInStock,
        CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);

        var product = await _db.Products
            .Include(p => p.InventoryItems)
            .FirstOrDefaultAsync(p => p.Id == productId && p.StoreId == storeId && p.IsActive, cancellationToken)
            ?? throw new InvalidOperationException("Product not found.");

        if (!isInStock)
        {
            foreach (var lot in product.InventoryItems)
            {
                lot.Quantity = 0;
                lot.LastReportedStockQuantity = 0;
            }

            if (product.InventoryItems.Count == 0)
                _db.Inventory.Add(CreatePresenceCatalogLot(product, 0, product.UnitPrice));
        }
        else
        {
            var available = product.InventoryItems.Sum(i => i.Quantity - i.ReservedQuantity);
            if (available <= 0)
            {
                var catalogLot = product.InventoryItems
                    .FirstOrDefault(i => i.LotNumber == PresenceCatalogLotNumber)
                    ?? product.InventoryItems.FirstOrDefault();

                if (catalogLot is null)
                {
                    _db.Inventory.Add(CreatePresenceCatalogLot(product, 1, product.UnitPrice));
                }
                else
                {
                    catalogLot.Quantity = Math.Max(catalogLot.ReservedQuantity + 1, 1);
                    catalogLot.LastReportedStockQuantity = catalogLot.Quantity;
                    catalogLot.NeedsOwnerExpiry = false;
                    if (string.IsNullOrWhiteSpace(catalogLot.LotNumber))
                        catalogLot.LotNumber = PresenceCatalogLotNumber;
                }
            }
        }

        await _db.SaveChangesAsync(cancellationToken);
        return (await GetProductAsync(storeId, productId, cancellationToken))!;
    }

    public async Task<OwnerProductDto> UpdateProductAsync(
        Guid storeId,
        Guid productId,
        string? category,
        int? quantity,
        CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);

        if (category is null && quantity is null)
            throw new InvalidOperationException("Provide category and/or quantity to update.");

        if (quantity is < 0)
            throw new InvalidOperationException("Quantity cannot be negative.");

        var product = await _db.Products
            .Include(p => p.InventoryItems)
            .FirstOrDefaultAsync(p => p.Id == productId && p.StoreId == storeId && p.IsActive, cancellationToken)
            ?? throw new InvalidOperationException("Product not found.");

        if (!string.IsNullOrWhiteSpace(category))
            product.Category = category.Trim();

        if (quantity is int targetQty)
        {
            var lots = product.InventoryItems
                .OrderBy(i => i.ExpiryDate)
                .ThenBy(i => i.CreatedAtUtc)
                .ToList();

            var current = lots.Sum(i => Math.Max(0, i.Quantity));
            if (lots.Count == 0)
            {
                _db.Inventory.Add(CreatePresenceCatalogLot(product, targetQty, product.UnitPrice));
            }
            else if (targetQty == current)
            {
                // no-op
            }
            else if (targetQty > current)
            {
                var primary = lots.FirstOrDefault(i => i.LotNumber == PresenceCatalogLotNumber) ?? lots[0];
                var delta = targetQty - current;
                primary.Quantity += delta;
                primary.LastReportedStockQuantity = primary.Quantity;
            }
            else
            {
                var remainingToRemove = current - targetQty;
                foreach (var lot in lots)
                {
                    if (remainingToRemove <= 0)
                        break;
                    var removable = Math.Max(0, lot.Quantity - lot.ReservedQuantity);
                    if (removable <= 0)
                        continue;
                    var take = Math.Min(removable, remainingToRemove);
                    lot.Quantity -= take;
                    lot.LastReportedStockQuantity = lot.Quantity;
                    remainingToRemove -= take;
                }

                if (remainingToRemove > 0)
                    throw new InvalidOperationException("Cannot reduce quantity below reserved stock.");
            }
        }

        await _db.SaveChangesAsync(cancellationToken);
        return (await GetProductAsync(storeId, productId, cancellationToken))!;
    }

    public const string PresenceCatalogLotNumber = "PRESENCE";

    private static InventoryItem CreatePresenceCatalogLot(Product product, int quantity, decimal unitPrice) =>
        new()
        {
            Product = product,
            Quantity = quantity,
            LastReportedStockQuantity = quantity,
            ReservedQuantity = 0,
            ExpiryDate = DateOnly.FromDateTime(DateTime.UtcNow.AddYears(5)),
            LotNumber = PresenceCatalogLotNumber,
            DiscountPercent = 0m,
            DiscountedUnitPrice = unitPrice,
            NeedsOwnerExpiry = false,
            IsManualExpiryOverride = true,
            IsManualDiscountOverride = false,
            UnitCostPrice = 0m,
            TaxType = StockTaxType.NotApplicable
        };

    public async Task<IReadOnlyList<OwnerProductDto>> FindSimilarProductsAsync(
        Guid storeId,
        string nameHint,
        int maxResults = 5,
        CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);

        var tokens = TokenizeName(nameHint);
        if (tokens.Count == 0)
            return Array.Empty<OwnerProductDto>();

        var candidates = await LoadProductsWithoutBarcodeAsync(storeId, cancellationToken);

        return candidates
            .Select(p => new { Row = p, Score = ScoreNameSimilarity(p.Name, tokens) })
            .Where(x => x.Score > 0)
            .OrderByDescending(x => x.Score)
            .ThenBy(x => x.Row.Name)
            .Take(Math.Clamp(maxResults, 1, 10))
            .Select(x => x.Row)
            .ToList();
    }

    public async Task<OwnerProductDto?> FindProductByNameAsync(
        Guid storeId,
        string nameHint,
        CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);

        var normalized = ProductNameNormalizer.Normalize(nameHint);
        if (normalized.Length == 0)
            return null;

        var candidates = await LoadProductsWithoutBarcodeAsync(storeId, cancellationToken);
        if (candidates.Count == 0)
            return null;

        var exact = candidates.FirstOrDefault(p => ProductNameNormalizer.Normalize(p.Name) == normalized);
        if (exact is not null)
            return exact;

        var tokens = TokenizeName(nameHint);
        if (tokens.Count == 0)
            return null;

        var best = candidates
            .Select(p => new { Product = p, Score = ScoreNameSimilarity(p.Name, tokens) })
            .Where(x => x.Score >= Math.Min(2, tokens.Count))
            .OrderByDescending(x => x.Score)
            .ThenBy(x => x.Product.Name)
            .Select(x => x.Product)
            .FirstOrDefault();

        return best;
    }

    public async Task<StockCodeMappingResult> ApplyStockCodeMappingAsync(
        ApplyStockCodeMappingRequest request,
        CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(request.StoreId, cancellationToken);

        var products = await _db.Products
            .Where(p => p.StoreId == request.StoreId && p.IsActive)
            .ToListAsync(cancellationToken);

        var byName = products
            .GroupBy(p => ProductNameNormalizer.Normalize(p.Name))
            .Where(g => g.Key.Length > 0)
            .ToDictionary(g => g.Key, g => g.ToList());

        var bySku = products
            .Where(p => !string.IsNullOrWhiteSpace(p.Sku))
            .GroupBy(p => p.Sku!.Trim(), StringComparer.OrdinalIgnoreCase)
            .ToDictionary(g => g.Key, g => g.ToList());

        var usedStockCodes = products
            .Where(p => !string.IsNullOrWhiteSpace(p.StockCode))
            .Select(p => p.StockCode!.Trim())
            .ToHashSet(StringComparer.OrdinalIgnoreCase);

        var updated = 0;
        var notFound = 0;
        var skipped = 0;
        var errors = new List<string>();

        foreach (var (line, index) in request.Lines.Select((line, index) => (line, index)))
        {
            var stockCode = line.StockCode?.Trim() ?? "";
            var productName = line.ProductName?.Trim() ?? "";

            if (stockCode.Length == 0 || productName.Length == 0)
            {
                skipped++;
                continue;
            }

            var nameKey = ProductNameNormalizer.Normalize(productName);
            List<Product>? matches = null;
            if (byName.TryGetValue(nameKey, out var byNameMatches))
                matches = byNameMatches;

            if (matches is null)
            {
                var tokens = TokenizeName(productName);
                var fuzzy = products
                    .Select(p => new { Product = p, Score = ScoreNameSimilarity(p.Name, tokens) })
                    .Where(x => x.Score > 0)
                    .OrderByDescending(x => x.Score)
                    .ThenBy(x => x.Product.Name.Length)
                    .FirstOrDefault();

                if (fuzzy is not null && fuzzy.Score >= Math.Min(2, tokens.Count))
                    matches = [fuzzy.Product];
            }

            if (matches is null && bySku.TryGetValue(stockCode, out var skuMatches))
                matches = skuMatches;

            if (matches is null || matches.Count == 0)
            {
                notFound++;
                errors.Add($"Row {index + 1}: no product named “{productName}”.");
                continue;
            }

            var product = matches.Count == 1
                ? matches[0]
                : CatalogDuplicateMerger.PickStockCodeTarget(matches);
            if (string.Equals(product.StockCode, stockCode, StringComparison.OrdinalIgnoreCase))
            {
                skipped++;
                continue;
            }

            if (usedStockCodes.Contains(stockCode) && !string.Equals(product.StockCode, stockCode, StringComparison.OrdinalIgnoreCase))
            {
                var conflict = products.First(p => string.Equals(p.StockCode, stockCode, StringComparison.OrdinalIgnoreCase));
                errors.Add($"Row {index + 1}: stock code {stockCode} is already used by “{conflict.Name}”.");
                continue;
            }

            if (!string.IsNullOrWhiteSpace(product.StockCode))
                usedStockCodes.Remove(product.StockCode.Trim());

            product.StockCode = stockCode;
            usedStockCodes.Add(stockCode);
            updated++;
        }

        if (updated > 0)
            await _db.SaveChangesAsync(cancellationToken);

        return new StockCodeMappingResult(updated, notFound, skipped, errors);
    }

    public async Task<StockCodeMappingResult> ImportStockCodeMappingFileAsync(
        Guid storeId,
        Stream fileStream,
        string fileName,
        CancellationToken cancellationToken = default)
    {
        var parsed = StockCodeMappingImportParser.Parse(fileStream, fileName);
        var lines = parsed
            .Select(row => new StockCodeMappingLine(row.StockCode, row.ProductName))
            .ToList();

        return await ApplyStockCodeMappingAsync(new ApplyStockCodeMappingRequest(storeId, lines), cancellationToken);
    }

    public Task<CatalogDuplicateMergeResult> MergeDuplicateProductsAsync(
        Guid storeId,
        CancellationToken cancellationToken = default)
        => CatalogDuplicateMerger.MergeByNormalizedNameAsync(_db, storeId, cancellationToken);

    public async Task<BarcodeCatalogImportResult> ImportBarcodeCatalogAsync(
        Guid storeId,
        Stream fileStream,
        string fileName,
        CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);

        var parsed = BarcodeCatalogImportParser.Parse(fileStream, fileName);
        var errors = new List<string>();
        var deduped = new Dictionary<string, BarcodeCatalogImportRow>(StringComparer.Ordinal);

        foreach (var row in parsed)
        {
            var barcode = BarcodeNormalizer.DigitsOnly(row.Barcode);
            if (barcode.Length < 8)
                continue;

            deduped.TryAdd(barcode, row with { Barcode = barcode });
        }

        var existing = await _db.Products
            .Where(p => p.StoreId == storeId && p.IsActive)
            .ToListAsync(cancellationToken);

        var byBarcode = new Dictionary<string, Product>(StringComparer.Ordinal);
        var byNormalizedName = new Dictionary<string, Product>(StringComparer.Ordinal);

        foreach (var product in existing)
        {
            if (!string.IsNullOrWhiteSpace(product.Barcode))
            {
                var key = BarcodeNormalizer.DigitsOnly(product.Barcode);
                if (key.Length >= 8)
                    byBarcode.TryAdd(key, product);
            }

            if (string.IsNullOrWhiteSpace(product.Barcode))
            {
                var nameKey = ProductNameNormalizer.Normalize(product.Name);
                if (nameKey.Length > 0)
                    byNormalizedName.TryAdd(nameKey, product);
            }
        }

        var created = 0;
        var updated = 0;
        var skipped = parsed.Count - deduped.Count;
        const int batchSize = 250;
        var pending = 0;

        foreach (var (barcode, row) in deduped)
        {
            var name = row.Name.Trim();
            if (name.Length == 0)
            {
                skipped++;
                continue;
            }

            if (byBarcode.TryGetValue(barcode, out var product))
            {
                var changed = false;
                if (!string.Equals(product.Name, name, StringComparison.Ordinal))
                {
                    product.Name = name;
                    changed = true;
                }

                if (!string.Equals(product.Barcode, barcode, StringComparison.Ordinal))
                {
                    product.Barcode = barcode;
                    changed = true;
                }

                if (!string.IsNullOrWhiteSpace(row.StockCode)
                    && !string.Equals(product.StockCode, row.StockCode, StringComparison.OrdinalIgnoreCase))
                {
                    product.StockCode = row.StockCode.Trim();
                    changed = true;
                }

                if (changed)
                    updated++;
                else
                    skipped++;

                continue;
            }

            var nameKey = ProductNameNormalizer.Normalize(name);
            if (byNormalizedName.TryGetValue(nameKey, out var matchedByName))
            {
                await EnsureBarcodeNotUsedByOtherAsync(storeId, barcode, matchedByName.Id, cancellationToken);

                var linked = false;
                if (!string.Equals(matchedByName.Name, name, StringComparison.Ordinal))
                {
                    matchedByName.Name = name;
                    linked = true;
                }

                if (!string.Equals(matchedByName.Barcode, barcode, StringComparison.Ordinal))
                {
                    matchedByName.Barcode = barcode;
                    linked = true;
                }

                ProductCodeResolver.EnsureSku(matchedByName);
                ProductCodeResolver.EnsureStockCode(matchedByName, row.StockCode);

                byBarcode[barcode] = matchedByName;
                byNormalizedName.Remove(nameKey);

                if (linked)
                    updated++;
                else
                    skipped++;

                continue;
            }

            var createdProduct = new Product
            {
                StoreId = storeId,
                Barcode = barcode,
                Name = name,
                Category = "General",
                UnitPrice = row.UnitPrice,
                IsActive = true
            };
            ProductCodeResolver.EnsureSku(createdProduct);
            ProductCodeResolver.EnsureStockCode(createdProduct, row.StockCode);

            _db.Products.Add(createdProduct);
            byBarcode[barcode] = createdProduct;
            created++;
            pending++;

            if (pending >= batchSize)
            {
                await _db.SaveChangesAsync(cancellationToken);
                pending = 0;
            }
        }

        if (pending > 0 || updated > 0)
            await _db.SaveChangesAsync(cancellationToken);

        return new BarcodeCatalogImportResult(parsed.Count, created, updated, skipped, errors);
    }

    private async Task EnsureBarcodeNotUsedByOtherAsync(
        Guid storeId,
        string barcode,
        Guid productId,
        CancellationToken cancellationToken)
    {
        var taken = await _db.Products.AnyAsync(
            p => p.StoreId == storeId && p.Id != productId && p.Barcode == barcode,
            cancellationToken);

        if (taken)
            throw new InvalidOperationException("This EAN is already linked to another product.");
    }

    private async Task AddOrIncrementInventoryAsync(
        Product product,
        int quantity,
        DateOnly expiryDate,
        decimal unitPrice,
        decimal unitCostPrice,
        StockTaxType taxType,
        bool hasExplicitExpiry,
        CancellationToken cancellationToken)
    {
        if (quantity <= 0)
            return;

        var lot = "BARCODE-SCAN";
        var inventory = await _db.Inventory
            .FirstOrDefaultAsync(
                i => i.ProductId == product.Id && i.ExpiryDate == expiryDate && i.LotNumber == lot,
                cancellationToken);

        var discount = hasExplicitExpiry ? ResolveDiscount(expiryDate) : 0m;

        if (inventory is null)
        {
            _db.Inventory.Add(new InventoryItem
            {
                ProductId = product.Id,
                Quantity = quantity,
                LastReportedStockQuantity = quantity,
                ReservedQuantity = 0,
                ExpiryDate = expiryDate,
                LotNumber = lot,
                DiscountPercent = discount,
                DiscountedUnitPrice = unitPrice * (1m - discount / 100m),
                NeedsOwnerExpiry = !hasExplicitExpiry,
                IsManualExpiryOverride = hasExplicitExpiry,
                IsManualDiscountOverride = false,
                UnitCostPrice = unitCostPrice,
                TaxType = taxType
            });
        }
        else
        {
            var previousQty = inventory.Quantity;
            var totalQty = previousQty + quantity;
            inventory.UnitCostPrice = totalQty > 0
                ? (previousQty * inventory.UnitCostPrice + quantity * unitCostPrice) / totalQty
                : unitCostPrice;
            inventory.TaxType = taxType;
            inventory.Quantity += quantity;
            inventory.NeedsOwnerExpiry = false;
            inventory.IsManualExpiryOverride = hasExplicitExpiry;
            if (hasExplicitExpiry && !inventory.IsManualDiscountOverride)
            {
                inventory.DiscountPercent = discount;
                inventory.DiscountedUnitPrice = unitPrice * (1m - discount / 100m);
            }
        }
    }

    private async Task<List<OwnerProductDto>> LoadProductsWithoutBarcodeAsync(
        Guid storeId,
        CancellationToken cancellationToken)
    {
        var rows = await _db.Products.AsNoTracking()
            .Where(p => p.StoreId == storeId && p.IsActive && (p.Barcode == null || p.Barcode == ""))
            .Select(p => new
            {
                p.Id,
                p.Sku,
                p.StockCode,
                p.Barcode,
                p.Name,
                p.Category,
                p.UnitPrice,
                p.ImageUrl,
                StockOnHand = p.InventoryItems.Sum(i => i.Quantity - i.ReservedQuantity),
                MaxDiscountPercent = p.InventoryItems.Any()
                    ? p.InventoryItems.Max(i => i.DiscountPercent)
                    : 0m,
                NearestExpiry = p.InventoryItems.Any()
                    ? p.InventoryItems.Min(i => (DateOnly?)i.ExpiryDate)
                    : null,
                NeedsOwnerExpiry = p.InventoryItems.Any(i => i.NeedsOwnerExpiry && i.Quantity > 0)
            })
            .ToListAsync(cancellationToken);

        return rows
            .Select(r => new OwnerProductDto(
                r.Id,
                r.Sku,
                r.StockCode,
                r.Barcode,
                r.Name,
                r.Category,
                r.UnitPrice,
                r.ImageUrl,
                r.StockOnHand,
                r.MaxDiscountPercent,
                r.NearestExpiry,
                r.NeedsOwnerExpiry,
                r.StockOnHand > 0))
            .ToList();
    }

    private async Task<IReadOnlyList<OwnerProductDto>> EnrichStockCodesAsync(
        Guid storeId,
        IReadOnlyList<OwnerProductDto> items,
        CancellationToken cancellationToken)
    {
        if (items.Count == 0 || items.All(i => !string.IsNullOrWhiteSpace(i.StockCode)))
            return items;

        var siblingCodes = await _db.Products.AsNoTracking()
            .Where(p => p.StoreId == storeId && p.IsActive && p.StockCode != null && p.StockCode != "")
            .Select(p => new { p.Name, p.StockCode })
            .ToListAsync(cancellationToken);

        var codesByName = siblingCodes
            .GroupBy(p => ProductNameNormalizer.Normalize(p.Name))
            .Where(g => g.Key.Length > 0)
            .ToDictionary(
                g => g.Key,
                g => g.Select(x => x.StockCode!.Trim())
                    .Distinct(StringComparer.OrdinalIgnoreCase)
                    .ToList());

        return items.Select(item =>
        {
            if (!string.IsNullOrWhiteSpace(item.StockCode))
                return item;

            var key = ProductNameNormalizer.Normalize(item.Name);
            if (!codesByName.TryGetValue(key, out var codes) || codes.Count != 1)
                return item;

            return item with { StockCode = codes[0] };
        }).ToList();
    }

    private static string NormalizeProductName(string? value) => ProductNameNormalizer.Normalize(value);

    private static IQueryable<Product> ApplySearchFilter(IQueryable<Product> query, string? search)
    {
        if (string.IsNullOrWhiteSpace(search))
            return query;

        var term = search.Trim().ToLowerInvariant();

        if (term.Length < 2)
        {
            return query.Where(p =>
                p.Name.ToLower().Contains(term) ||
                (p.Sku != null && p.Sku.ToLower().Contains(term)) ||
                (p.StockCode != null && p.StockCode.ToLower().Contains(term)) ||
                (p.Barcode != null && p.Barcode.ToLower().Contains(term)));
        }

        return query.Where(p =>
            p.Name.ToLower().Contains(term) ||
            (p.Sku != null && p.Sku.ToLower().Contains(term)) ||
            (p.StockCode != null && p.StockCode.ToLower().Contains(term)) ||
            (p.Barcode != null && p.Barcode.ToLower().Contains(term)) ||
            p.Category.ToLower().Contains(term));
    }

    private static List<string> TokenizeName(string value)
    {
        return value
            .ToLowerInvariant()
            .Split([' ', '-', '/', ',', '.', '(', ')'], StringSplitOptions.RemoveEmptyEntries)
            .Where(t => t.Length >= 3)
            .Distinct()
            .ToList();
    }

    private static int ScoreNameSimilarity(string catalogName, IReadOnlyList<string> tokens)
    {
        var name = catalogName.ToLowerInvariant();
        return tokens.Count(token => name.Contains(token));
    }

    private async Task RecordStockReceiptAsync(
        Guid storeId,
        Guid productId,
        string? supplierName,
        string? invoiceNumber,
        int quantity,
        decimal unitCostPrice,
        DateOnly expiryDate,
        string lotNumber,
        CancellationToken cancellationToken)
    {
        if (quantity <= 0)
            return;

        var inventory = await _db.Inventory
            .FirstOrDefaultAsync(
                i => i.ProductId == productId && i.ExpiryDate == expiryDate && i.LotNumber == lotNumber,
                cancellationToken);
        if (inventory is null)
            return;

        _db.StockReceipts.Add(new StockReceipt
        {
            StoreId = storeId,
            ProductId = productId,
            InventoryItemId = inventory.Id,
            SupplierName = string.IsNullOrWhiteSpace(supplierName) ? null : supplierName.Trim(),
            InvoiceNumber = string.IsNullOrWhiteSpace(invoiceNumber) ? null : invoiceNumber.Trim(),
            Quantity = quantity,
            UnitCostPrice = unitCostPrice,
            ExpiryDate = expiryDate,
            ReceivedAtUtc = DateTime.UtcNow
        });
        await _db.SaveChangesAsync(cancellationToken);
    }

    public async Task<OwnerProductDto> SetProductImageAsync(
        Guid storeId,
        Guid productId,
        string imageUrl,
        CancellationToken cancellationToken = default)
    {
        await _storeScope.EnsureCanAccessStoreAsync(storeId, cancellationToken);

        if (string.IsNullOrWhiteSpace(imageUrl))
            throw new InvalidOperationException("Image URL is required.");

        var trimmed = imageUrl.Trim();
        if (trimmed.Length > 2048)
            throw new InvalidOperationException("Image URL is too long.");

        var product = await _db.Products
            .FirstOrDefaultAsync(p => p.Id == productId && p.StoreId == storeId && p.IsActive, cancellationToken)
            ?? throw new InvalidOperationException("Product not found.");

        product.ImageUrl = trimmed;
        product.UpdatedAtUtc = DateTime.UtcNow;
        await _db.SaveChangesAsync(cancellationToken);

        return (await GetProductAsync(storeId, productId, cancellationToken))!;
    }

    private static decimal ResolveDiscount(DateOnly expiryDate)
    {
        var daysLeft = expiryDate.DayNumber - DateOnly.FromDateTime(DateTime.UtcNow).DayNumber;
        if (daysLeft <= 1) return 50m;
        if (daysLeft <= 3) return 30m;
        if (daysLeft <= 7) return 15m;
        return 0m;
    }
}
