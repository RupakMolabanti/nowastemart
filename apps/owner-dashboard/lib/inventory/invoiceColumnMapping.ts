export type InvoiceColumnRole =
  | "ignore"
  | "name"
  | "qty"
  | "unitCost"
  | "lineTotal"
  | "tax"
  | "taxAmount"
  | "expiry";

export type SavedInvoiceColumnMapping = {
  headerRowIndex: number;
  roles: InvoiceColumnRole[];
};

function storageKey(storeId: string, supplierName: string) {
  const supplier = supplierName.trim().toLowerCase() || "default";
  return `nowastemart:invoice-column-map:${storeId}:${supplier}`;
}

export function loadInvoiceColumnMapping(
  storeId: string,
  supplierName: string
): SavedInvoiceColumnMapping | null {
  if (typeof window === "undefined" || !storeId) return null;
  try {
    const raw = localStorage.getItem(storageKey(storeId, supplierName));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedInvoiceColumnMapping;
    if (!parsed || !Array.isArray(parsed.roles) || typeof parsed.headerRowIndex !== "number") {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveInvoiceColumnMapping(
  storeId: string,
  supplierName: string,
  mapping: SavedInvoiceColumnMapping
) {
  if (typeof window === "undefined" || !storeId) return;
  try {
    localStorage.setItem(storageKey(storeId, supplierName), JSON.stringify(mapping));
  } catch {
    // ignore quota / private mode
  }
}

export function rolesFromGuess(colCount: number, guess?: {
  nameCol?: number;
  NameCol?: number;
  qtyCol?: number;
  QtyCol?: number;
  unitCostCol?: number | null;
  UnitCostCol?: number | null;
  lineTotalCol?: number | null;
  LineTotalCol?: number | null;
  taxCol?: number | null;
  TaxCol?: number | null;
  taxAmountCol?: number | null;
  TaxAmountCol?: number | null;
  expiryCol?: number | null;
  ExpiryCol?: number | null;
  headerRowIndex?: number;
  HeaderRowIndex?: number;
} | null): { headerRowIndex: number; roles: InvoiceColumnRole[] } {
  const roles: InvoiceColumnRole[] = Array.from({ length: colCount }, () => "ignore");
  if (!guess) return { headerRowIndex: 0, roles };

  const nameCol = guess.nameCol ?? guess.NameCol ?? -1;
  const qtyCol = guess.qtyCol ?? guess.QtyCol ?? -1;
  const unitCostCol = guess.unitCostCol ?? guess.UnitCostCol ?? null;
  const lineTotalCol = guess.lineTotalCol ?? guess.LineTotalCol ?? null;
  const taxCol = guess.taxCol ?? guess.TaxCol ?? null;
  const taxAmountCol = guess.taxAmountCol ?? guess.TaxAmountCol ?? null;
  const expiryCol = guess.expiryCol ?? guess.ExpiryCol ?? null;
  const headerRowIndex = guess.headerRowIndex ?? guess.HeaderRowIndex ?? 0;

  if (nameCol >= 0 && nameCol < colCount) roles[nameCol] = "name";
  if (qtyCol >= 0 && qtyCol < colCount) roles[qtyCol] = "qty";
  if (unitCostCol != null && unitCostCol >= 0 && unitCostCol < colCount) roles[unitCostCol] = "unitCost";
  if (lineTotalCol != null && lineTotalCol >= 0 && lineTotalCol < colCount) {
    roles[lineTotalCol] = "lineTotal";
  }
  if (taxCol != null && taxCol >= 0 && taxCol < colCount) roles[taxCol] = "tax";
  if (taxAmountCol != null && taxAmountCol >= 0 && taxAmountCol < colCount) {
    roles[taxAmountCol] = "taxAmount";
  }
  if (expiryCol != null && expiryCol >= 0 && expiryCol < colCount) roles[expiryCol] = "expiry";

  return { headerRowIndex, roles };
}

export function mappingIndexes(roles: InvoiceColumnRole[]) {
  const nameCol = roles.indexOf("name");
  const qtyCol = roles.indexOf("qty");
  const unitCostCol = roles.indexOf("unitCost");
  const lineTotalCol = roles.indexOf("lineTotal");
  const taxCol = roles.indexOf("tax");
  const taxAmountCol = roles.indexOf("taxAmount");
  const expiryCol = roles.indexOf("expiry");
  return {
    nameCol,
    qtyCol,
    unitCostCol: unitCostCol >= 0 ? unitCostCol : null,
    lineTotalCol: lineTotalCol >= 0 ? lineTotalCol : null,
    taxCol: taxCol >= 0 ? taxCol : null,
    taxAmountCol: taxAmountCol >= 0 ? taxAmountCol : null,
    expiryCol: expiryCol >= 0 ? expiryCol : null,
  };
}
