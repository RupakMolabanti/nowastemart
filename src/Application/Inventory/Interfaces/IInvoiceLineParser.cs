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
    string? Barcode = null,
    /// <summary>Quantity as printed on the invoice, before pack expansion.</summary>
    decimal? PrintedQuantity = null,
    /// <summary>Unit or carton price as printed on the invoice.</summary>
    decimal? PrintedUnitPrice = null,
    /// <summary>Line amount as printed on the invoice.</summary>
    decimal? PrintedLineTotal = null,
    /// <summary>True when units per carton came from a printed pack column.</summary>
    bool PackPrinted = false,
    /// <summary>Short reason for the quantity and cost chosen after the amount check.</summary>
    string? QuantityReason = null,
    /// <summary>True when quantity, price, and amount need the owner to check the line.</summary>
    bool NeedsReview = false,
    /// <summary>Sellable units from a printed Units column, when the invoice has one.</summary>
    decimal? PrintedUnits = null,
    /// <summary>Shipped quantity when the invoice prints ordered and shipped separately.</summary>
    decimal? ShippedQuantity = null);
