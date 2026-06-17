using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;
using ClosedXML.Excel;

if (args.Length >= 2 && string.Equals(args[0], "--inspect", StringComparison.OrdinalIgnoreCase))
{
    using var wb = new XLWorkbook(args[1]);
    foreach (var ws in wb.Worksheets)
    {
        var a1 = ws.Cell(1, 1).GetFormattedString().Trim();
        Console.WriteLine($"{ws.Name}\trows={ws.LastRowUsed()?.RowNumber()}\tA1={a1[..Math.Min(a1.Length, 80)]}");
    }
    return 0;
}

if (args.Length >= 4 && string.Equals(args[0], "--redistribute", StringComparison.OrdinalIgnoreCase))
{
    var inputCsv = args[1];
    var outputCsv = args[2];
    if (!TryParseSpreadRange(args.AsSpan(3), out var spreadFrom, out var spreadTo))
    {
        Console.Error.WriteLine("Usage: SalesXlsxConverter --redistribute <input.csv> <output.csv> --from yyyy-MM-dd --to yyyy-MM-dd");
        return 1;
    }

    var csvRows = ReadCsvRows(inputCsv);
    SpreadDatesEvenly(csvRows, spreadFrom, spreadTo);
    WriteCsv(outputCsv, csvRows);
    Console.WriteLine($"Redistributed {csvRows.Count} rows from {FormatDay(spreadFrom)} to {FormatDay(spreadTo)} → {outputCsv}");
    return 0;
}

if (args.Length < 2)
{
    Console.Error.WriteLine("Usage:");
    Console.Error.WriteLine("  SalesXlsxConverter <input.xlsx> <output.csv> [--from yyyy-MM-dd] [--to yyyy-MM-dd]");
    Console.Error.WriteLine("  SalesXlsxConverter --redistribute <input.csv> <output.csv> --from yyyy-MM-dd --to yyyy-MM-dd");
    return 1;
}

var inputPath = args[0];
var outputPath = args[1];
var hasSpread = TryParseSpreadRange(args.AsSpan(2), out var rangeFrom, out var rangeTo);
var defaultSoldAt = new DateTime(2026, 3, 31, 23, 59, 59, DateTimeKind.Utc);

using var workbook = new XLWorkbook(inputPath);
var rows = new List<SaleRow>();
var skipped = 0;

foreach (var sheet in workbook.Worksheets)
{
    var sheetSoldAt = TryParseDateFromSheet(sheet) ?? defaultSoldAt;
    ParseSheet(sheet, sheetSoldAt, rows, ref skipped);
}

if (hasSpread)
    SpreadDatesEvenly(rows, rangeFrom, rangeTo);

WriteCsv(outputPath, rows);
Console.WriteLine($"Wrote {rows.Count} rows to {outputPath} (skipped {skipped} rows across {workbook.Worksheets.Count} sheets).");
if (hasSpread)
    Console.WriteLine($"Spread sale dates evenly from {FormatDay(rangeFrom)} to {FormatDay(rangeTo)} for testing.");
return 0;

static void WriteCsv(string outputPath, List<SaleRow> rows)
{
    using var writer = new StreamWriter(outputPath, false, new UTF8Encoding(true));
    writer.WriteLine("Sku,Quantity,UnitPrice,SoldAt");
    foreach (var row in rows.OrderBy(r => r.SoldAtUtc).ThenBy(r => r.Sku, StringComparer.OrdinalIgnoreCase))
    {
        writer.WriteLine(string.Join(",",
            CsvEscape(row.Sku),
            row.Quantity.ToString(CultureInfo.InvariantCulture),
            row.UnitPrice.ToString("0.00", CultureInfo.InvariantCulture),
            row.SoldAtUtc.ToString("yyyy-MM-ddTHH:mm:ss'Z'", CultureInfo.InvariantCulture)));
    }
}

static List<SaleRow> ReadCsvRows(string inputPath)
{
    var lines = File.ReadAllLines(inputPath);
    var rows = new List<SaleRow>();
    for (var i = 1; i < lines.Length; i++)
    {
        var line = lines[i].Trim();
        if (line.Length == 0) continue;
        var parts = SplitCsvLine(line);
        if (parts.Count < 4) continue;
        if (!int.TryParse(parts[1], NumberStyles.Integer, CultureInfo.InvariantCulture, out var qty)) continue;
        if (!decimal.TryParse(parts[2], NumberStyles.Number, CultureInfo.InvariantCulture, out var price)) continue;
        if (!DateTime.TryParse(parts[3], CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal, out var soldAt)) continue;
        rows.Add(new SaleRow(parts[0], qty, price, DateTime.SpecifyKind(soldAt.ToUniversalTime(), DateTimeKind.Utc)));
    }

    return rows;
}

static List<string> SplitCsvLine(string line)
{
    var result = new List<string>();
    var current = new StringBuilder();
    var inQuotes = false;
    for (var i = 0; i < line.Length; i++)
    {
        var c = line[i];
        if (c == '"')
        {
            inQuotes = !inQuotes;
            continue;
        }

        if (c == ',' && !inQuotes)
        {
            result.Add(current.ToString());
            current.Clear();
            continue;
        }

        current.Append(c);
    }

    result.Add(current.ToString());
    return result;
}

static bool TryParseSpreadRange(ReadOnlySpan<string> args, out DateTime fromUtc, out DateTime toUtc)
{
    fromUtc = default;
    toUtc = default;
    DateTime? from = null;
    DateTime? to = null;

    for (var i = 0; i < args.Length - 1; i++)
    {
        if (string.Equals(args[i], "--from", StringComparison.OrdinalIgnoreCase)
            && DateTime.TryParse(args[i + 1], CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal, out var f))
            from = DateTime.SpecifyKind(f.Date, DateTimeKind.Utc);

        if (string.Equals(args[i], "--to", StringComparison.OrdinalIgnoreCase)
            && DateTime.TryParse(args[i + 1], CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal, out var t))
            to = DateTime.SpecifyKind(t.Date, DateTimeKind.Utc);
    }

    if (from is null || to is null)
        return false;

    fromUtc = from.Value;
    toUtc = to.Value.AddHours(23).AddMinutes(59).AddSeconds(59);
    if (fromUtc > toUtc)
        (fromUtc, toUtc) = (toUtc.Date, fromUtc.Date.AddHours(23).AddMinutes(59).AddSeconds(59));

    return true;
}

static void SpreadDatesEvenly(List<SaleRow> rows, DateTime fromUtc, DateTime toUtc)
{
    if (rows.Count == 0) return;

    var startDay = DateOnly.FromDateTime(fromUtc);
    var endDay = DateOnly.FromDateTime(toUtc);
    var dayCount = endDay.DayNumber - startDay.DayNumber + 1;
    if (dayCount <= 0) dayCount = 1;

    for (var i = 0; i < rows.Count; i++)
    {
        var dayOffset = (int)((long)i * dayCount / rows.Count);
        var day = startDay.AddDays(Math.Min(dayOffset, dayCount - 1));
        // Stagger hour within the day so rows on same day don't all share one timestamp.
        var hour = 9 + (i % 10);
        var soldAt = new DateTime(day.Year, day.Month, day.Day, hour, 0, 0, DateTimeKind.Utc);
        rows[i] = rows[i] with { SoldAtUtc = soldAt };
    }
}

static string FormatDay(DateTime utc) => DateOnly.FromDateTime(utc).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);

static void ParseSheet(IXLWorksheet sheet, DateTime soldAtUtc, List<SaleRow> output, ref int skipped)
{
    var lastRow = sheet.LastRowUsed()?.RowNumber() ?? 0;
    if (lastRow == 0) return;

    var headerRow = FindHeaderRow(sheet, lastRow);
    if (headerRow is null) return;

    for (var r = headerRow.Value + 1; r <= lastRow; r++)
    {
        var skuRaw = sheet.Cell(r, 1).GetFormattedString().Trim();
        if (string.IsNullOrWhiteSpace(skuRaw)) continue;
        if (IsTotalRow(skuRaw)) continue;

        var sku = ExtractSku(skuRaw);
        if (string.IsNullOrWhiteSpace(sku))
        {
            skipped++;
            continue;
        }

        var unitPrice = ParseDecimal(sheet.Cell(r, 3));
        var quantity = ParseDecimal(sheet.Cell(r, 5));
        if (quantity <= 0)
        {
            skipped++;
            continue;
        }

        if (unitPrice <= 0)
            unitPrice = quantity > 0 ? ParseDecimal(sheet.Cell(r, 10)) / quantity : 0;

        if (unitPrice <= 0)
        {
            skipped++;
            continue;
        }

        output.Add(new SaleRow(
            sku,
            (int)Math.Round(quantity, MidpointRounding.AwayFromZero),
            Math.Round(unitPrice, 2, MidpointRounding.AwayFromZero),
            soldAtUtc));
    }
}

static int? FindHeaderRow(IXLWorksheet sheet, int lastRow)
{
    for (var r = 1; r <= Math.Min(lastRow, 10); r++)
    {
        var c1 = sheet.Cell(r, 1).GetFormattedString().Trim();
        var c5 = sheet.Cell(r, 5).GetFormattedString().Trim();
        if (c1.Contains("Unit Price", StringComparison.OrdinalIgnoreCase)
            && c5.Contains("Quantity", StringComparison.OrdinalIgnoreCase))
        {
            return r;
        }
    }

    // Fallback: first row with numeric quantity in col 5
    for (var r = 1; r <= Math.Min(lastRow, 15); r++)
    {
        if (ParseDecimal(sheet.Cell(r, 5)) > 0 && !string.IsNullOrWhiteSpace(sheet.Cell(r, 1).GetFormattedString()))
            return r - 1;
    }

    return 2;
}

static DateTime? TryParseDateFromSheet(IXLWorksheet sheet)
{
    for (var r = 1; r <= Math.Min(sheet.LastRowUsed()?.RowNumber() ?? 0, 5); r++)
    {
        for (var c = 1; c <= 8; c++)
        {
            var cell = sheet.Cell(r, c);
            if (cell.DataType == XLDataType.DateTime)
                return DateTime.SpecifyKind(cell.GetDateTime(), DateTimeKind.Utc);

            var text = cell.GetFormattedString();
            if (TryParseDate(text, out var parsed))
                return parsed;
        }
    }

    var name = sheet.Name;
    if (TryParseDate(name, out var fromName))
        return fromName;

    return null;
}

static bool TryParseDate(string text, out DateTime utc)
{
    utc = default;
    if (string.IsNullOrWhiteSpace(text)) return false;

    var patterns = new[]
    {
        @"\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{4}\b",
        @"\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b",
        @"\b\d{4}-\d{2}-\d{2}\b"
    };

    foreach (var pattern in patterns)
    {
        var match = Regex.Match(text, pattern, RegexOptions.IgnoreCase);
        if (!match.Success) continue;
        if (DateTime.TryParse(match.Value, CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal, out var parsed))
        {
            utc = DateTime.SpecifyKind(parsed, DateTimeKind.Utc).Date.AddHours(23).AddMinutes(59).AddSeconds(59);
            return true;
        }
    }

    return false;
}

static string ExtractSku(string raw)
{
    var text = raw.Replace("\r", "").Trim();
    if (text.Contains('\n'))
    {
        var lastLine = text.Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).Last();
        if (!string.IsNullOrWhiteSpace(lastLine))
            text = lastLine;
    }

    return text.Trim().Trim('"');
}

static bool IsTotalRow(string skuRaw) =>
    skuRaw.Contains("total", StringComparison.OrdinalIgnoreCase)
    || skuRaw.Contains("subtotal", StringComparison.OrdinalIgnoreCase);

static decimal ParseDecimal(IXLCell cell)
{
    if (cell.DataType == XLDataType.Number)
        return (decimal)cell.GetDouble();

    var text = cell.GetFormattedString().Trim();
    if (decimal.TryParse(text, NumberStyles.Number, CultureInfo.InvariantCulture, out var d))
        return d;

    if (decimal.TryParse(text, NumberStyles.Number, CultureInfo.CurrentCulture, out d))
        return d;

    return 0;
}

static string CsvEscape(string value)
{
    if (value.Contains(',') || value.Contains('"') || value.Contains('\n'))
        return $"\"{value.Replace("\"", "\"\"")}\"";
    return value;
}

internal sealed record SaleRow(string Sku, int Quantity, decimal UnitPrice, DateTime SoldAtUtc);
