using System.Globalization;
using System.Text;
using CsvHelper;
using CsvHelper.Configuration;
using ExcelDataReader;

namespace Supermarket.Infrastructure.Inventory;

internal sealed record BarcodeCatalogImportRow(string Barcode, string Name, decimal UnitPrice, string? StockCode = null);

internal static class BarcodeCatalogImportParser
{
    public static IReadOnlyList<BarcodeCatalogImportRow> Parse(Stream stream, string fileName)
    {
        var extension = Path.GetExtension(fileName).ToLowerInvariant();
        return extension switch
        {
            ".csv" => ParseCsv(stream),
            ".xls" or ".xlsx" => ParseExcel(stream),
            _ => throw new InvalidOperationException("Unsupported file type. Upload a .csv, .xls, or .xlsx file.")
        };
    }

    private static IReadOnlyList<BarcodeCatalogImportRow> ParseCsv(Stream stream)
    {
        using var reader = new StreamReader(stream, Encoding.UTF8, detectEncodingFromByteOrderMarks: true, leaveOpen: true);
        using var csv = new CsvReader(reader, new CsvConfiguration(CultureInfo.InvariantCulture)
        {
            HasHeaderRecord = true,
            MissingFieldFound = null,
            BadDataFound = null,
            TrimOptions = TrimOptions.Trim
        });

        if (!csv.Read() || !csv.ReadHeader())
            return Array.Empty<BarcodeCatalogImportRow>();

        var headers = csv.HeaderRecord ?? Array.Empty<string>();
        var stockCodeIdx = FindColumn(headers, "stockcode", "stock code");
        var barcodeIdx = FindColumn(headers, "barcode", "scan code", "scancode", "ean", "upc", "code");
        var nameIdx = FindColumn(headers, "name", "description", "productname", "product name", "item");
        var priceIdx = FindColumn(headers, "price", "unitprice", "unit price", "selling price", "sell price");

        if (barcodeIdx < 0 || nameIdx < 0 || priceIdx < 0)
        {
            throw new InvalidOperationException(
                "CSV must include barcode, name, and price columns (e.g. Barcode, Name, Price).");
        }

        var rows = new List<BarcodeCatalogImportRow>();
        while (csv.Read())
        {
            var barcode = csv.GetField(barcodeIdx)?.Trim() ?? "";
            var name = csv.GetField(nameIdx)?.Trim() ?? "";
            var priceText = csv.GetField(priceIdx)?.Trim() ?? "";
            if (!TryParsePrice(priceText, out var price))
                continue;

            var stockCode = stockCodeIdx >= 0 ? csv.GetField(stockCodeIdx)?.Trim() : null;
            rows.Add(new BarcodeCatalogImportRow(barcode, name, price, string.IsNullOrWhiteSpace(stockCode) ? null : stockCode));
        }

        return rows;
    }

    private static IReadOnlyList<BarcodeCatalogImportRow> ParseExcel(Stream stream)
    {
        Encoding.RegisterProvider(CodePagesEncodingProvider.Instance);
        using var reader = ExcelReaderFactory.CreateReader(stream);
        var rows = new List<BarcodeCatalogImportRow>();
        var rowNum = 0;
        var idealposMode = false;
        var idealStockCodeIdx = -1;
        var idealScanIdx = 0;
        var idealDescIdx = 3;
        var idealPriceIdx = 12;

        while (reader.Read())
        {
            rowNum++;
            string Get(int index) =>
                index < reader.FieldCount
                    ? reader.GetValue(index)?.ToString()?.Trim() ?? ""
                    : "";

            if (!idealposMode)
            {
                var cells = Enumerable.Range(0, reader.FieldCount).Select(Get).ToList();
                if (cells.Any(c => c.Equals("Scan Code", StringComparison.OrdinalIgnoreCase))
                    && cells.Any(c => c.Equals("Description", StringComparison.OrdinalIgnoreCase)))
                {
                    idealposMode = true;
                    idealStockCodeIdx = FindColumn(cells, "stockcode", "stock code");
                    idealScanIdx = FindColumn(cells, "scan code", "scancode", "barcode", "ean", "upc");
                    idealDescIdx = FindColumn(cells, "description", "name", "productname", "product name");
                    // Header may be "Selling Prices" (plural) — match that too.
                    idealPriceIdx = FindColumn(cells, "price", "unitprice", "unit price", "selling price", "selling prices", "sell price");
                    if (idealScanIdx < 0) idealScanIdx = 0;
                    if (idealDescIdx < 0) idealDescIdx = 3;
                    if (idealPriceIdx < 0) idealPriceIdx = 12;
                    // Idealpos prints "Scan Code" in column 1 but puts the barcode value in column 0.
                    if (idealScanIdx > 0)
                        idealScanIdx = 0;
                    // "Selling Prices" header sits on the tier label column; the amount is the next cell.
                    if (idealPriceIdx >= 0
                        && cells[idealPriceIdx].Equals("Selling Prices", StringComparison.OrdinalIgnoreCase)
                        && idealPriceIdx + 1 < cells.Count)
                        idealPriceIdx++;
                    continue;
                }

                if (rowNum == 1)
                {
                    var stockCodeIdx = FindColumn(cells, "stockcode", "stock code");
                    var barcodeIdx = FindColumn(cells, "barcode", "scan code", "scancode", "ean", "upc", "code");
                    var nameIdx = FindColumn(cells, "name", "description", "productname", "product name", "item");
                    var priceIdx = FindColumn(cells, "price", "unitprice", "unit price", "selling price", "sell price");
                    if (barcodeIdx >= 0 && nameIdx >= 0 && priceIdx >= 0)
                    {
                        while (reader.Read())
                        {
                            barcodeIdx = Math.Min(barcodeIdx, reader.FieldCount - 1);
                            nameIdx = Math.Min(nameIdx, reader.FieldCount - 1);
                            priceIdx = Math.Min(priceIdx, reader.FieldCount - 1);
                            var barcode = Get(barcodeIdx);
                            var name = Get(nameIdx);
                            var priceText = Get(priceIdx);
                            if (!TryParsePrice(priceText, out var price))
                                continue;
                            var importedStockCode = stockCodeIdx >= 0 ? Get(stockCodeIdx) : null;
                            rows.Add(new BarcodeCatalogImportRow(barcode, name, price, string.IsNullOrWhiteSpace(importedStockCode) ? null : importedStockCode));
                        }

                        return rows;
                    }
                }

                continue;
            }

            var stockCode = idealStockCodeIdx >= 0 ? Get(idealStockCodeIdx) : "";
            var scan = Get(idealScanIdx);
            // Same Idealpos quirk as stock-code import: value often sits in column 0.
            if (string.IsNullOrWhiteSpace(scan))
                scan = Get(0);
            var description = Get(idealDescIdx);
            var tier = Get(11);
            var priceValue = Get(idealPriceIdx);

            if (string.IsNullOrWhiteSpace(scan) && !string.IsNullOrWhiteSpace(tier) && tier.Contains(':'))
                continue;

            if (IsSectionHeader(scan, description))
                continue;

            if (string.IsNullOrWhiteSpace(scan) || string.IsNullOrWhiteSpace(description))
                continue;

            if (!TryParsePrice(priceValue, out var unitPrice))
                continue;

            rows.Add(new BarcodeCatalogImportRow(scan, description, unitPrice, string.IsNullOrWhiteSpace(stockCode) ? null : stockCode));
        }

        if (!idealposMode && rows.Count == 0)
        {
            throw new InvalidOperationException(
                "Could not find product rows. Use an Idealpos stock listing export or a CSV with Barcode, Name, and Price columns.");
        }

        return rows;
    }

    private static bool IsSectionHeader(string scan, string description)
    {
        if (!string.IsNullOrWhiteSpace(description))
            return false;

        return scan.StartsWith("Supplier ", StringComparison.OrdinalIgnoreCase)
            || scan.Equals("No Default Supplier", StringComparison.OrdinalIgnoreCase);
    }

    private static int FindColumn(IReadOnlyList<string> headers, params string[] candidates)
    {
        for (var i = 0; i < headers.Count; i++)
        {
            var normalized = NormalizeHeader(headers[i]);
            if (candidates.Any(c => normalized == NormalizeHeader(c)))
                return i;
        }

        return -1;
    }

    private static string NormalizeHeader(string value)
        => new string(value.Where(char.IsLetterOrDigit).ToArray()).ToLowerInvariant();

    private static bool TryParsePrice(string? value, out decimal price)
    {
        price = 0m;
        if (string.IsNullOrWhiteSpace(value))
            return false;

        return decimal.TryParse(value, NumberStyles.Number, CultureInfo.InvariantCulture, out price)
            || decimal.TryParse(value, NumberStyles.Number, CultureInfo.CurrentCulture, out price);
    }
}
