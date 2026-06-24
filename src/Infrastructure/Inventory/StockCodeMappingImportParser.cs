using System.Globalization;
using System.Text;
using ExcelDataReader;

namespace Supermarket.Infrastructure.Inventory;

internal sealed record StockCodeMappingImportRow(string StockCode, string ProductName);

internal static class StockCodeMappingImportParser
{
    public static IReadOnlyList<StockCodeMappingImportRow> Parse(Stream stream, string fileName)
    {
        var extension = Path.GetExtension(fileName).ToLowerInvariant();
        return extension switch
        {
            ".csv" => ParseCsv(stream),
            ".xls" or ".xlsx" => ParseExcel(stream),
            _ => throw new InvalidOperationException("Unsupported file type. Upload a .csv, .xls, or .xlsx file.")
        };
    }

    private static IReadOnlyList<StockCodeMappingImportRow> ParseCsv(Stream stream)
    {
        using var reader = new StreamReader(stream, Encoding.UTF8, detectEncodingFromByteOrderMarks: true, leaveOpen: true);
        using var csv = new CsvHelper.CsvReader(reader, new CsvHelper.Configuration.CsvConfiguration(CultureInfo.InvariantCulture)
        {
            HasHeaderRecord = true,
            MissingFieldFound = null,
            BadDataFound = null,
            TrimOptions = CsvHelper.Configuration.TrimOptions.Trim
        });

        if (!csv.Read() || !csv.ReadHeader())
            return Array.Empty<StockCodeMappingImportRow>();

        var headers = csv.HeaderRecord ?? Array.Empty<string>();
        var stockCodeIdx = FindColumn(headers, "stockcode", "stock code", "code");
        var nameIdx = FindColumn(headers, "name", "description", "productname", "product name", "item");

        if (stockCodeIdx < 0 || nameIdx < 0)
            throw new InvalidOperationException("CSV must include Stock Code and Product Name (or Description) columns.");

        var rows = new List<StockCodeMappingImportRow>();
        while (csv.Read())
        {
            var stockCode = csv.GetField(stockCodeIdx)?.Trim() ?? "";
            var name = csv.GetField(nameIdx)?.Trim() ?? "";
            if (stockCode.Length == 0 || name.Length == 0)
                continue;

            rows.Add(new StockCodeMappingImportRow(stockCode, name));
        }

        return rows;
    }

    private static IReadOnlyList<StockCodeMappingImportRow> ParseExcel(Stream stream)
    {
        Encoding.RegisterProvider(CodePagesEncodingProvider.Instance);
        using var reader = ExcelReaderFactory.CreateReader(stream);
        var rows = new List<StockCodeMappingImportRow>();
        var listingMode = false;
        var stockCodeIdx = 0;
        var nameIdx = 3;

        while (reader.Read())
        {
            string Get(int index) =>
                index < reader.FieldCount
                    ? reader.GetValue(index)?.ToString()?.Trim() ?? ""
                    : "";

            if (!listingMode)
            {
                var cells = Enumerable.Range(0, reader.FieldCount).Select(Get).ToList();
                var hasDescription = cells.Any(c => c.Equals("Description", StringComparison.OrdinalIgnoreCase));
                var hasCode = cells.Any(c => c.Equals("Code", StringComparison.OrdinalIgnoreCase)
                    || c.Equals("Stock Code", StringComparison.OrdinalIgnoreCase)
                    || c.Equals("Scan Code", StringComparison.OrdinalIgnoreCase));

                if (hasDescription && hasCode)
                {
                    listingMode = true;
                    stockCodeIdx = FindColumn(cells, "stockcode", "stock code");
                    if (stockCodeIdx < 0)
                        stockCodeIdx = FindColumn(cells, "code", "scan code", "scancode");
                    nameIdx = FindColumn(cells, "description", "name", "productname", "product name");
                    if (nameIdx < 0) nameIdx = 3;
                    // Idealpos data rows often put stock code in column 0 even when the header "Code" is in column 1.
                    if (stockCodeIdx > 0)
                        stockCodeIdx = 0;
                    continue;
                }

                continue;
            }

            var stockCode = Get(stockCodeIdx);
            if (string.IsNullOrWhiteSpace(stockCode))
                stockCode = Get(0);

            var name = Get(nameIdx);
            if (string.IsNullOrWhiteSpace(stockCode) || string.IsNullOrWhiteSpace(name))
                continue;

            if (name.Equals("Description", StringComparison.OrdinalIgnoreCase)
                || stockCode.Equals("Code", StringComparison.OrdinalIgnoreCase)
                || name.StartsWith("Page ", StringComparison.OrdinalIgnoreCase))
                continue;

            rows.Add(new StockCodeMappingImportRow(stockCode, name));
        }

        if (rows.Count == 0)
            throw new InvalidOperationException("Could not find stock code rows. Use an Idealpos stock listing or CSV with Stock Code and Description.");

        return rows;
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
}
