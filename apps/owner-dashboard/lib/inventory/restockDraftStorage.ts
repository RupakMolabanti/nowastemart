import type { RestockSheetDraftRow, RestockTaxType } from "./restockExport";

const STORAGE_PREFIX = "nowastemart:restock-sheet-draft:";

export type RestockSheetDraft = {
  sheetLines: RestockSheetDraftRow[];
  globalSupplierName: string;
  globalInvoiceNumber: string;
};

function storageKey(storeId: string) {
  return `${STORAGE_PREFIX}${storeId}`;
}

function isTaxType(value: unknown): value is RestockTaxType {
  return value === "Gst" || value === "GstFree" || value === "NotApplicable";
}

function isDraftRow(value: unknown): value is RestockSheetDraftRow {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.id === "string" &&
    (row.mode === "receive" || row.mode === "new" || row.mode === "manual") &&
    typeof row.barcode === "string" &&
    typeof row.name === "string" &&
    typeof row.stockCode === "string" &&
    typeof row.sku === "string" &&
    typeof row.category === "string" &&
    typeof row.unitPrice === "string" &&
    typeof row.unitCostPrice === "string" &&
    isTaxType(row.taxType) &&
    typeof row.quantityToAdd === "string" &&
    typeof row.expiryDate === "string" &&
    (row.catalogProductId === null || typeof row.catalogProductId === "string") &&
    typeof row.currentStock === "number"
  );
}

function readRaw(storeId: string): string | null {
  if (!storeId || typeof window === "undefined") return null;
  try {
    const fromLocal = window.localStorage.getItem(storageKey(storeId));
    if (fromLocal) return fromLocal;
    // Migrate drafts saved by the earlier sessionStorage autosave.
    const fromSession = window.sessionStorage.getItem(storageKey(storeId));
    if (fromSession) {
      window.localStorage.setItem(storageKey(storeId), fromSession);
      window.sessionStorage.removeItem(storageKey(storeId));
      return fromSession;
    }
  } catch {
    return null;
  }
  return null;
}

function parseDraft(raw: string): RestockSheetDraft | null {
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const lines = Array.isArray(parsed.sheetLines) ? parsed.sheetLines.filter(isDraftRow) : [];
    return {
      sheetLines: lines,
      globalSupplierName: typeof parsed.globalSupplierName === "string" ? parsed.globalSupplierName : "",
      globalInvoiceNumber: typeof parsed.globalInvoiceNumber === "string" ? parsed.globalInvoiceNumber : "",
    };
  } catch {
    return null;
  }
}

export function loadRestockDraft(storeId: string): RestockSheetDraft | null {
  const raw = readRaw(storeId);
  if (!raw) return null;
  const draft = parseDraft(raw);
  if (!draft) return null;
  if (
    draft.sheetLines.length === 0 &&
    !draft.globalSupplierName.trim() &&
    !draft.globalInvoiceNumber.trim()
  ) {
    return null;
  }
  return draft;
}

export function saveRestockDraft(storeId: string, draft: RestockSheetDraft): boolean {
  if (!storeId || typeof window === "undefined") return false;
  if (draft.sheetLines.length === 0) return false;
  try {
    window.localStorage.setItem(storageKey(storeId), JSON.stringify(draft));
    try {
      window.sessionStorage.removeItem(storageKey(storeId));
    } catch {
      // ignore
    }
    return true;
  } catch {
    return false;
  }
}

export function clearRestockDraft(storeId: string) {
  if (!storeId || typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(storageKey(storeId));
    window.sessionStorage.removeItem(storageKey(storeId));
  } catch {
    // ignore
  }
}

export function hasRestockDraft(storeId: string): boolean {
  return loadRestockDraft(storeId) !== null;
}
