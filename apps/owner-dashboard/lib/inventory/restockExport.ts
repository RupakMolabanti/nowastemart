export type RestockTaxType = "Gst" | "GstFree" | "NotApplicable";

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
  quantityToAdd: number;
  expiryDate: string;
  catalogProductId: string | null;
  supplierName: string;
};

function taxLabel(taxType: RestockTaxType) {
  switch (taxType) {
    case "Gst":
      return "GST";
    case "GstFree":
      return "GST-free";
    default:
      return "Not applicable";
  }
}

function escapeCsv(value: string | number) {
  const text = String(value);
  if (/[",\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function buildPosRestockCsv(lines: RestockSheetLine[], includeExpiry: boolean) {
  const headers = includeExpiry
    ? ["Barcode", "StockCode", "SKU", "Name", "Quantity", "UnitCost", "UnitPrice", "Tax", "TotalCost", "ExpiryDate"]
    : ["Barcode", "StockCode", "SKU", "Name", "Quantity", "UnitCost", "UnitPrice", "Tax", "TotalCost"];

  const rows = lines.map((line) => {
    const totalCost = line.unitCostPrice * line.quantityToAdd;
    const digits = line.barcode.replace(/\D/g, "");
    const sku = line.sku || (digits.length >= 8 ? digits : "");
    const stockCode = line.stockCode || sku;
    const base = [
      line.barcode,
      stockCode,
      sku,
      line.name,
      line.quantityToAdd,
      line.unitCostPrice.toFixed(2),
      line.unitPrice.toFixed(2),
      taxLabel(line.taxType),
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
