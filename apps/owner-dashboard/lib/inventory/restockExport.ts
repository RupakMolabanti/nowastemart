export type RestockTaxType = "Gst" | "GstFree";

export type RestockSheetLine = {
  id: string;
  mode: "receive" | "new" | "manual";
  barcode: string;
  stockCode: string;
  name: string;
  sku: string;
  category: string;
  unitPrice: number;
  unitCostPrice: number;
  taxType: RestockTaxType;
  /** Line GST dollars from invoice when known; null if not stated. */
  taxAmount: number | null;
  quantityToAdd: number;
  expiryDate: string;
  catalogProductId: string | null;
  supplierName: string;
};

/** Editable in-sheet row while entering stock (string fields for inline inputs). */
export type RestockSheetDraftRow = {
  id: string;
  mode: "receive" | "new" | "manual";
  barcode: string;
  stockCode: string;
  name: string;
  sku: string;
  category: string;
  unitPrice: string;
  unitCostPrice: string;
  taxType: RestockTaxType;
  /** Empty string when invoice did not state a GST dollar amount. */
  taxAmount: string;
  quantityToAdd: string;
  expiryDate: string;
  catalogProductId: string | null;
  currentStock: number;
  similarBypassed?: boolean;
  /**
   * Full-invoice load only: catalog name was a fuzzy best match (not exact).
   * Used for row highlighting — not set for scan-map / one-by-one flow.
   */
  invoiceNameMatch?: "exact" | "best_match" | "possible_match";
  /** Supplier product code from the invoice, remembered after save. */
  supplierCode?: string;
  /** Staged invoice line this row was filled from, so the owner can switch it. */
  stagedLineId?: string;
  suggestedProductId?: string;
  suggestedProductName?: string;
  suggestedBarcode?: string;
  suggestedStockCode?: string;
  suggestedSku?: string;
  suggestedCategory?: string;
  suggestedUnitPrice?: number;
  suggestedStockOnHand?: number;
  /** Invoice line description when qty/cost were taken from an invoice line. */
  invoiceLineName?: string;
  /** 1-based product line on the invoice this row's qty/cost came from. */
  invoiceSourceLine?: number;
  /** Why invoice quantity and cost were chosen. */
  invoiceQuantityReason?: string;
  /** True when invoice quantity and cost need checking before save. */
  invoiceNeedsReview?: boolean;
};

export function draftRowTotalCost(row: RestockSheetDraftRow): number | null {
  const qty = Number(row.quantityToAdd);
  const cost = Number(row.unitCostPrice);
  if (!Number.isFinite(qty) || qty <= 0 || !Number.isFinite(cost) || cost < 0) return null;
  return qty * cost;
}

export function parseSheetDraftRow(
  row: RestockSheetDraftRow,
  rowNumber: number,
  supplierName: string
): { ok: true; line: RestockSheetLine } | { ok: false; error: string } {
  const label = `Row ${rowNumber}`;
  const name = row.name.trim();
  if (!name) return { ok: false, error: `${label}: product name is required.` };

  const unitPrice = Number(row.unitPrice);
  if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
    return { ok: false, error: `${label} (${name}): enter a valid shelf price.` };
  }

  const unitCostPrice = Number(row.unitCostPrice);
  if (!Number.isFinite(unitCostPrice) || unitCostPrice < 0) {
    return { ok: false, error: `${label} (${name}): enter a valid cost price.` };
  }

  const quantityToAdd = Number(row.quantityToAdd);
  if (!Number.isFinite(quantityToAdd) || quantityToAdd <= 0) {
    return { ok: false, error: `${label} (${name}): enter quantity.` };
  }

  const taxAmountRaw = row.taxAmount.trim();
  let taxAmount: number | null = null;
  if (taxAmountRaw) {
    const parsedTax = Number(taxAmountRaw);
    if (!Number.isFinite(parsedTax) || parsedTax < 0) {
      return { ok: false, error: `${label} (${name}): enter a valid GST amount, or leave blank.` };
    }
    taxAmount = parsedTax;
  }

  if (!row.expiryDate) {
    return { ok: false, error: `${label} (${name}): expiry date is required.` };
  }

  if ((row.invoiceNameMatch === "possible_match" || row.invoiceNameMatch === "best_match") && !row.catalogProductId) {
    return { ok: false, error: `${label} (${name}): confirm the possible catalog match, or mark it as a new product.` };
  }

  if ((row.mode === "new" || row.mode === "manual") && row.invoiceLineName && !row.category.trim()) {
    return { ok: false, error: `${label} (${name}): choose a category.` };
  }

  const barcode = row.barcode.trim();
  if (!barcode) return { ok: false, error: `${label}: barcode or code is required.` };

  const digits = barcode.replace(/\D/g, "");
  const sku = row.sku.trim() || (digits.length >= 8 ? digits : "");

  return {
    ok: true,
    line: {
      id: row.id,
      mode: row.mode,
      barcode,
      stockCode: row.stockCode.trim(),
      name,
      sku,
      category: row.category.trim(),
      unitPrice,
      unitCostPrice,
      taxType: row.taxType,
      taxAmount,
      quantityToAdd,
      expiryDate: row.expiryDate,
      catalogProductId: row.catalogProductId,
      supplierName,
    },
  };
}

export function parseAllDraftRows(
  rows: RestockSheetDraftRow[],
  supplierName: string
): { ok: true; lines: RestockSheetLine[] } | { ok: false; error: string } {
  if (rows.length === 0) return { ok: false, error: "Scan or search products to add lines to the sheet." };

  const lines: RestockSheetLine[] = [];
  for (let i = 0; i < rows.length; i++) {
    const parsed = parseSheetDraftRow(rows[i], i + 1, supplierName);
    if (!parsed.ok) return parsed;
    lines.push(parsed.line);
  }
  return { ok: true, lines };
}

function taxLabel(taxType: RestockTaxType) {
  return taxType === "Gst" ? "GST" : "GST-free";
}

function escapeCsv(value: string | number) {
  const text = String(value);
  if (/[",\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function buildPosRestockCsv(lines: RestockSheetLine[], includeExpiry: boolean) {
  const headers = includeExpiry
    ? ["Barcode", "StockCode", "SKU", "Name", "Quantity", "UnitCost", "UnitPrice", "Tax", "GstAmount", "TotalCost", "ExpiryDate"]
    : ["Barcode", "StockCode", "SKU", "Name", "Quantity", "UnitCost", "UnitPrice", "Tax", "GstAmount", "TotalCost"];

  const rows = lines.map((line) => {
    const totalCost = line.unitCostPrice * line.quantityToAdd;
    const digits = line.barcode.replace(/\D/g, "");
    const sku = line.sku || (digits.length >= 8 ? digits : "");
    const stockCode = line.stockCode || sku;
    const gstAmount = line.taxAmount == null ? "" : line.taxAmount.toFixed(2);
    const base = [
      line.barcode,
      stockCode,
      sku,
      line.name,
      line.quantityToAdd,
      line.unitCostPrice.toFixed(2),
      line.unitPrice.toFixed(2),
      taxLabel(line.taxType),
      gstAmount,
      totalCost.toFixed(2),
    ];
    return includeExpiry ? [...base, line.expiryDate] : base;
  });

  return [headers, ...rows].map((row) => row.map(escapeCsv).join(",")).join("\r\n");
}

export function downloadPosRestockCsv(lines: RestockSheetLine[], includeExpiry: boolean, storeId: string) {
  const csv = buildPosRestockCsv(lines, includeExpiry);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const stamp = new Date().toISOString().slice(0, 10);
  const suffix = includeExpiry ? "with-expiry" : "no-expiry";
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `pos-restock-${storeId.slice(0, 8)}-${stamp}-${suffix}.csv`;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function sheetLineTotalCost(line: RestockSheetLine) {
  return line.unitCostPrice * line.quantityToAdd;
}

export function sheetGrandTotalCost(lines: RestockSheetLine[]) {
  return lines.reduce((sum, line) => sum + sheetLineTotalCost(line), 0);
}
