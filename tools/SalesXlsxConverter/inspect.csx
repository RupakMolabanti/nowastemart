using ClosedXML.Excel;
using var wb = new XLWorkbook(@"C:\Users\Rupak\Downloads\Stock Item Sales.xlsx");
foreach (var ws in wb.Worksheets) {
  var r1 = ws.Cell(1,1).GetFormattedString();
  var r1b = ws.Cell(1,2).GetFormattedString();
  Console.WriteLine($"{ws.Name} | A1={r1.Substring(0, Math.Min(60, r1.Length))} | rows={ws.LastRowUsed()?.RowNumber()}");
}
