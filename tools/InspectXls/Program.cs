using System.Text;
using ExcelDataReader;
using Supermarket.Infrastructure.Inventory;

Encoding.RegisterProvider(CodePagesEncodingProvider.Instance);
using var stream = File.OpenRead(@"C:\Users\Rupak\Downloads\Stock Items Listing.xls");
var rows = BarcodeCatalogImportParser.Parse(stream, "Stock Items Listing.xls");
Console.WriteLine($"Parsed: {rows.Count}");
Console.WriteLine($"First: {rows[0].Barcode} | {rows[0].Name} | {rows[0].UnitPrice}");
Console.WriteLine($"Last: {rows[^1].Barcode} | {rows[^1].Name} | {rows[^1].UnitPrice}");
