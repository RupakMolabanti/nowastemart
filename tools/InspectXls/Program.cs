using System.Text;
using Supermarket.Infrastructure.Inventory;

Encoding.RegisterProvider(CodePagesEncodingProvider.Instance);

var path = args.Length > 0
    ? args[0]
    : @"C:\Users\Rupak\Downloads\Stock Items Listing_LATEST (2).xls";

using var stream = File.OpenRead(path);
var rows = BarcodeCatalogImportParser.Parse(stream, Path.GetFileName(path));
Console.WriteLine($"Parsed: {rows.Count}");
if (rows.Count > 0)
{
    Console.WriteLine($"First: {rows[0].Barcode} | {rows[0].Name} | {rows[0].UnitPrice}");
    Console.WriteLine($"Last: {rows[^1].Barcode} | {rows[^1].Name} | {rows[^1].UnitPrice}");
}
