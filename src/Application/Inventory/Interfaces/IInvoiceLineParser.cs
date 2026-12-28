namespace Supermarket.Application.Inventory.Interfaces;

/// <summary>Raw invoice lines before catalog matching (mother format intermediate).</summary>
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
    bool IsFree,
    /// <summary>Restock tax: "Gst" or "GstFree". Null when the invoice did not state tax.</summary>
    string? TaxType = null,
    /// <summary>Line GST/tax dollars when printed on the invoice. Null when not stated.</summary>
    decimal? TaxAmount = null,
    /// <summary>Best-before / expiry when printed on the invoice or pack slip merge.</summary>
    DateOnly? ExpiryDate = null,
    /// <summary>Barcode / EAN when printed on the invoice. Digits only when usable.</summary>
    string? Barcode = null);
