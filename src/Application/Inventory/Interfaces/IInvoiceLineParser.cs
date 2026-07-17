namespace Supermarket.Application.Inventory.Interfaces;

public interface IInvoiceLineParser
{
    string Name { get; }

    bool CanParse(string fullText, string? supplierName);

    InvoiceParseRawResult Parse(string fullText);
}

public sealed record InvoiceParseRawResult(
    string SupplierHint,
    string? InvoiceNumber,
    string? InvoiceDate,
    IReadOnlyList<InvoiceParseRawLine> Lines,
    IReadOnlyList<string> Warnings);

public sealed record InvoiceParseRawLine(
    string RawName,
    string CleanedName,
    string? SupplierCode,
    string? UnitType,
    int UnitsPerCarton,
    int CartonsOrdered,
    int CartonsReceived,
    int ReceivedUnits,
    decimal CartonPrice,
    decimal UnitCost,
    decimal LineTotal,
    bool IsFree);
