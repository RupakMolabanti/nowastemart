using CsvHelper;
using CsvHelper.Configuration;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using System.Globalization;
using Supermarket.Application.Common.Interfaces;
using Supermarket.Application.Pos.Interfaces;
using Supermarket.Application.Pos.Models;
using Supermarket.Domain.Entities;

namespace Supermarket.Infrastructure.Pos;

public sealed class PosIntegrationService : IPosIntegrationService
{
    private readonly IApplicationDbContext _db;
    private readonly PosSyncOptions _options;
    private readonly ILogger<PosIntegrationService> _logger;

    public PosIntegrationService(IApplicationDbContext db, IOptions<PosSyncOptions> options, ILogger<PosIntegrationService> logger)
    {
        _db = db;
        _options = options.Value;
        _logger = logger;
    }

    public async Task<PosSalesUploadResult> ImportSalesCsvAsync(Guid storeId, Stream csvStream, CancellationToken cancellationToken = default)
    {
        using var reader = new StreamReader(csvStream);
        using var csv = new CsvReader(reader, CultureInfo.InvariantCulture);

        var rows = new List<PosSaleJsonRow>();
        await foreach (var row in csv.GetRecordsAsync<SaleCsvRow>(cancellationToken))
            rows.Add(new PosSaleJsonRow(row.ProductId, row.Quantity, row.UnitPrice, row.SoldAtUtc));

        return await ImportSalesRowsAsync(storeId, rows, "csv", cancellationToken);
    }

    public async Task<PosSalesUploadResult> ImportOwnerSalesCsvBySkuAsync(
        Guid storeId,
        Stream csvStream,
        OwnerSalesCsvImportOptions options,
        CancellationToken cancellationToken = default)
    {
        var rangeFrom = options.RangeFromUtc.Kind == DateTimeKind.Unspecified
            ? DateTime.SpecifyKind(options.RangeFromUtc, DateTimeKind.Utc)
            : options.RangeFromUtc.ToUniversalTime();
        var rangeTo = options.RangeToUtc.Kind == DateTimeKind.Unspecified
            ? DateTime.SpecifyKind(options.RangeToUtc, DateTimeKind.Utc)
            : options.RangeToUtc.ToUniversalTime();

        if (rangeFrom > rangeTo)
            (rangeFrom, rangeTo) = (rangeTo, rangeFrom);

        // Include entire end day when caller passes a date-only value.
        if (options.RangeToUtc.TimeOfDay == TimeSpan.Zero)
            rangeTo = rangeTo.Date.AddDays(1).AddTicks(-1);

        using var reader = new StreamReader(csvStream);
        using var csv = new CsvReader(reader, CultureInfo.InvariantCulture);
        csv.Context.RegisterClassMap<OwnerSaleCsvRowMap>();

        var parsedRows = new List<OwnerSaleCsvRow>();
        await foreach (var row in csv.GetRecordsAsync<OwnerSaleCsvRow>(cancellationToken))
            parsedRows.Add(row);

        var errors = new List<string>();
        var warnings = new List<string>();
        var imported = 0;
        var failed = 0;
        var skippedOutOfRange = 0;
        var importedUnmappedSku = 0;
        var replacedExisting = 0;

        var storeProducts = await _db.Products
            .Where(p => p.StoreId == storeId && p.Sku != null)
            .ToListAsync(cancellationToken);
        var (productsBySku, productsByNormalizedSku) = BuildProductSkuLookups(storeProducts);

        if (storeProducts.Count == 0)
            warnings.Add("No catalog synced yet — sales will import by SKU only until you run Sync stock on Integrations.");

        var pendingSales = new List<SaleEvent>();
        var seenExternalRefs = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        var rowIndex = 0;
        foreach (var row in parsedRows)
        {
            rowIndex++;
            var sku = row.Sku?.Trim();
            if (string.IsNullOrWhiteSpace(sku))
            {
                failed++;
                if (errors.Count < 25)
                    errors.Add($"Row {rowIndex}: missing SKU.");
                continue;
            }

            if (!TryParseSoldAtUtc(row, out var soldAtUtc))
            {
                failed++;
                if (errors.Count < 25)
                    errors.Add($"Row {rowIndex} ({sku}): invalid or missing sale date.");
                continue;
            }

            if (soldAtUtc < rangeFrom || soldAtUtc > rangeTo)
            {
                skippedOutOfRange++;
                continue;
            }

            if (!TryResolveProductBySku(sku, productsBySku, productsByNormalizedSku, out var product))
            {
                if (row.UnitPrice <= 0)
                {
                    failed++;
                    if (errors.Count < 25)
                        errors.Add($"Row {rowIndex} ({sku}): unit price required when SKU is not in catalog.");
                    continue;
                }

                var unmappedQty = row.Quantity <= 0 ? 1 : row.Quantity;
                var unmappedRef = BuildOwnerCsvExternalRef(storeId, sku, soldAtUtc, unmappedQty, row.UnitPrice, rowIndex);

                if (!seenExternalRefs.Add(unmappedRef))
                    continue;

                if (!options.ReplaceExistingInRange)
                {
                    var duplicate = await _db.SaleEvents.AnyAsync(
                        s => s.StoreId == storeId && s.ExternalRef == unmappedRef,
                        cancellationToken);
                    if (duplicate)
                        continue;
                }

                pendingSales.Add(new SaleEvent
                {
                    StoreId = storeId,
                    Sku = sku,
                    ProductName = NormalizeCsvText(row.ProductName),
                    CategoryName = NormalizeCsvText(row.CategoryName),
                    Quantity = unmappedQty,
                    UnitPrice = row.UnitPrice,
                    SoldAtUtc = soldAtUtc,
                    Source = "owner-csv",
                    ExternalRef = unmappedRef
                });
                importedUnmappedSku++;
                continue;
            }

            var qty = row.Quantity <= 0 ? 1 : row.Quantity;
            var unitPrice = row.UnitPrice > 0 ? row.UnitPrice : product.UnitPrice;
            var externalRef = BuildOwnerCsvExternalRef(storeId, sku, soldAtUtc, qty, unitPrice, rowIndex);

            if (!seenExternalRefs.Add(externalRef))
                continue;

            if (!options.ReplaceExistingInRange)
            {
                var duplicate = await _db.SaleEvents.AnyAsync(
                    s => s.StoreId == storeId && s.ExternalRef == externalRef,
                    cancellationToken);
                if (duplicate)
                    continue;
            }

            pendingSales.Add(new SaleEvent
            {
                StoreId = storeId,
                ProductId = product.Id,
                Sku = sku,
                ProductName = NormalizeCsvText(row.ProductName),
                CategoryName = NormalizeCsvText(row.CategoryName),
                Quantity = qty,
                UnitPrice = unitPrice,
                SoldAtUtc = soldAtUtc,
                Source = "owner-csv",
                ExternalRef = externalRef
            });
        }

        if (options.ReplaceExistingInRange && pendingSales.Count > 0)
        {
            var existing = await _db.SaleEvents
                .Where(s => s.StoreId == storeId
                    && s.Source == "owner-csv"
                    && s.SoldAtUtc >= rangeFrom
                    && s.SoldAtUtc <= rangeTo)
                .ToListAsync(cancellationToken);

            if (existing.Count > 0)
            {
                _db.SaleEvents.RemoveRange(existing);
                replacedExisting = existing.Count;
            }
        }
        else if (options.ReplaceExistingInRange && pendingSales.Count == 0 && parsedRows.Count > 0)
        {
            warnings.Add("Nothing imported — existing sales in this date range were kept.");
        }

        foreach (var sale in pendingSales)
            _db.SaleEvents.Add(sale);

        imported = pendingSales.Count;

        _db.PosSyncLogs.Add(new PosSyncLog
        {
            StoreId = storeId,
            Source = "owner-csv",
            ImportedSalesRows = imported,
            ImportedProducts = 0,
            ImportedInventoryRows = 0,
            Status = failed == 0 ? "Success" : "Partial",
            Notes = $"Range {rangeFrom:o} to {rangeTo:o}. Skipped out of range: {skippedOutOfRange}. Unmapped SKU: {importedUnmappedSku}. Replaced: {replacedExisting}."
        });

        await _db.SaveChangesAsync(cancellationToken);
        return new PosSalesUploadResult(imported, failed, errors, skippedOutOfRange, replacedExisting, importedUnmappedSku, warnings);
    }

    private static bool TryParseSoldAtUtc(OwnerSaleCsvRow row, out DateTime soldAtUtc)
    {
        if (row.SoldAtUtc != default)
        {
            soldAtUtc = row.SoldAtUtc.Kind == DateTimeKind.Unspecified
                ? DateTime.SpecifyKind(row.SoldAtUtc, DateTimeKind.Utc)
                : row.SoldAtUtc.ToUniversalTime();
            return true;
        }

        if (!string.IsNullOrWhiteSpace(row.SoldAtText)
            && DateTime.TryParse(row.SoldAtText, CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal | DateTimeStyles.AdjustToUniversal, out var parsed))
        {
            soldAtUtc = parsed.ToUniversalTime();
            return true;
        }

        soldAtUtc = default;
        return false;
    }

    private static string BuildOwnerCsvExternalRef(Guid storeId, string sku, DateTime soldAtUtc, int qty, decimal unitPrice, int rowIndex)
        => $"owner-csv:{storeId:N}:{sku}:{soldAtUtc:yyyyMMddHHmmss}:{qty}:{unitPrice}:{rowIndex}";

    public async Task<PosSalesUploadResult> ImportSalesJsonAsync(Guid storeId, IReadOnlyList<PosSaleJsonRow> rows, CancellationToken cancellationToken = default)
    {
        return await ImportSalesRowsAsync(storeId, rows, "json", cancellationToken);
    }

    private async Task<PosSalesUploadResult> ImportSalesRowsAsync(Guid storeId, IReadOnlyList<PosSaleJsonRow> rows, string source, CancellationToken cancellationToken)
    {
        var errors = new List<string>();
        var imported = 0;
        var failed = 0;

        foreach (var row in rows)
        {
            var product = await _db.Products.FirstOrDefaultAsync(p => p.Id == row.ProductId && p.StoreId == storeId, cancellationToken);
            if (product is null)
            {
                failed++;
                errors.Add($"Product not found in store: {row.ProductId}");
                continue;
            }

            _db.SaleEvents.Add(new SaleEvent
            {
                StoreId = storeId,
                ProductId = row.ProductId,
                Quantity = Math.Max(1, row.Quantity),
                UnitPrice = row.UnitPrice > 0 ? row.UnitPrice : product.UnitPrice,
                SoldAtUtc = row.SoldAtUtc == default ? DateTime.UtcNow : row.SoldAtUtc,
                Source = source == "json" ? "pos-json" : "pos-csv"
            });

            var inv = await _db.Inventory.FirstOrDefaultAsync(i => i.ProductId == row.ProductId && i.Quantity > 0, cancellationToken);
            if (inv is not null)
                inv.Quantity = Math.Max(0, inv.Quantity - Math.Max(1, row.Quantity));

            imported++;
        }

        _db.PosSyncLogs.Add(new PosSyncLog
        {
            StoreId = storeId,
            Source = source,
            ImportedSalesRows = imported,
            ImportedProducts = 0,
            ImportedInventoryRows = 0,
            Status = failed == 0 ? "Success" : "Partial",
            Notes = failed == 0 ? null : $"{failed} failed rows"
        });

        await _db.SaveChangesAsync(cancellationToken);
        return new PosSalesUploadResult(imported, failed, errors);
    }

    public async Task<PosInboxSyncResult> ProcessSalesInboxAsync(CancellationToken cancellationToken = default)
    {
        var dir = _options.InboxDirectory;
        if (!Directory.Exists(dir))
            return new PosInboxSyncResult(0, 0, 0);

        var files = Directory.GetFiles(dir, "*_sales.csv");
        var processed = 0;
        var imported = 0;
        var failed = 0;

        foreach (var file in files)
        {
            cancellationToken.ThrowIfCancellationRequested();
            var name = Path.GetFileName(file);
            var prefix = name.Split('_')[0];
            if (!Guid.TryParse(prefix, out var storeId))
            {
                failed++;
                _logger.LogWarning("POS file ignored, invalid store prefix: {File}", name);
                continue;
            }

            await using var stream = File.OpenRead(file);
            var result = await ImportSalesCsvAsync(storeId, stream, cancellationToken);
            imported += result.ImportedRows;
            failed += result.FailedRows;
            processed++;

            var archiveDir = Path.Combine(dir, "processed");
            Directory.CreateDirectory(archiveDir);
            var target = Path.Combine(archiveDir, name);
            if (File.Exists(target)) File.Delete(target);
            File.Move(file, target);
        }

        return new PosInboxSyncResult(processed, imported, failed);
    }

    private static (Dictionary<string, Product> ByExact, Dictionary<string, Product> ByNormalized) BuildProductSkuLookups(
        IReadOnlyList<Product> products)
    {
        var byExact = new Dictionary<string, Product>(StringComparer.OrdinalIgnoreCase);
        var byNormalized = new Dictionary<string, Product>(StringComparer.OrdinalIgnoreCase);

        foreach (var product in products)
        {
            if (string.IsNullOrWhiteSpace(product.Sku))
                continue;

            var sku = product.Sku.Trim();
            byExact[sku] = product;

            var normalized = NormalizeNumericSkuKey(sku);
            if (normalized is not null)
                byNormalized.TryAdd(normalized, product);
        }

        return (byExact, byNormalized);
    }

    private static bool TryResolveProductBySku(
        string csvSku,
        Dictionary<string, Product> byExact,
        Dictionary<string, Product> byNormalized,
        out Product product)
    {
        if (byExact.TryGetValue(csvSku, out product!))
            return true;

        var normalized = NormalizeNumericSkuKey(csvSku);
        if (normalized is not null && byNormalized.TryGetValue(normalized, out product!))
            return true;

        product = null!;
        return false;
    }

    /// <summary>Maps POS SKUs like 0112 to catalog SKU 112 (numeric SKUs only).</summary>
    private static string? NormalizeNumericSkuKey(string sku)
    {
        var trimmed = sku.Trim();
        if (trimmed.Length == 0 || !trimmed.All(char.IsDigit))
            return null;

        var withoutLeadingZeros = trimmed.TrimStart('0');
        return withoutLeadingZeros.Length == 0 ? "0" : withoutLeadingZeros;
    }

    private static string? NormalizeCsvText(string? value)
    {
        if (string.IsNullOrWhiteSpace(value)) return null;
        return value.Trim();
    }

    private sealed class SaleCsvRow
    {
        public Guid ProductId { get; set; }
        public int Quantity { get; set; }
        public decimal UnitPrice { get; set; }
        public DateTime SoldAtUtc { get; set; }
    }

    private sealed class OwnerSaleCsvRow
    {
        public string? Sku { get; set; }
        public string? ProductName { get; set; }
        public string? CategoryName { get; set; }
        public int Quantity { get; set; }
        public decimal UnitPrice { get; set; }
        public DateTime SoldAtUtc { get; set; }
        public string? SoldAtText { get; set; }
    }

    private sealed class OwnerSaleCsvRowMap : ClassMap<OwnerSaleCsvRow>
    {
        public OwnerSaleCsvRowMap()
        {
            Map(m => m.Sku).Name("Sku", "SKU", "sku");
            Map(m => m.ProductName).Name(
                "ProductName", "Product Name", "Name", "Product", "ItemName", "Item Name", "Description")
                .Optional();
            Map(m => m.CategoryName).Name(
                "CategoryName", "Category Name", "Category", "Dept", "Department")
                .Optional();
            Map(m => m.Quantity).Name("Quantity", "Qty", "quantity", "Units");
            Map(m => m.UnitPrice).Name("UnitPrice", "Price", "Unit Price", "unit_price");
            Map(m => m.SoldAtUtc).Name("SoldAtUtc", "sold_at_utc").Optional();
            Map(m => m.SoldAtText).Name("SoldAt", "SaleDate", "Date", "sold_at", "sold_date").Optional();
        }
    }
}
