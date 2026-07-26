import type { RestockSheetDraftRow, RestockTaxType } from "./restockExport";

const STORAGE_PREFIX = "nowastemart:restock-sheet-draft:";
const MULTI_STORAGE_PREFIX = "nowastemart:restock-sheet-drafts:";

export type RestockSheetDraft = {
  sheetLines: RestockSheetDraftRow[];
  globalSupplierName: string;
  globalInvoiceNumber: string;
};

export type RestockSheetDraftRecord = RestockSheetDraft & {
  id: string;
  name: string;
  savedAt: number;
};

export type RestockSheetDraftSummary = {
  id: string;
  name: string;
  supplierName: string;
  invoiceNumber: string;
  lineCount: number;
  savedAt: number;
};

function legacyStorageKey(storeId: string) {
  return `${STORAGE_PREFIX}${storeId}`;
}

function multiStorageKey(storeId: string) {
  return `${MULTI_STORAGE_PREFIX}${storeId}`;
}

function isTaxType(value: unknown): value is RestockTaxType {
  return value === "Gst" || value === "GstFree";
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
    (isTaxType(row.taxType) || row.taxType === "NotApplicable") &&
    (row.taxAmount === undefined || typeof row.taxAmount === "string") &&
    typeof row.quantityToAdd === "string" &&
    typeof row.expiryDate === "string" &&
    (row.catalogProductId === null || typeof row.catalogProductId === "string") &&
    typeof row.currentStock === "number"
  );
}

function readLegacyRaw(storeId: string): string | null {
  if (!storeId || typeof window === "undefined") return null;
  try {
    const fromLocal = window.localStorage.getItem(legacyStorageKey(storeId));
    if (fromLocal) return fromLocal;
    // Migrate drafts saved by the earlier sessionStorage autosave.
    const fromSession = window.sessionStorage.getItem(legacyStorageKey(storeId));
    if (fromSession) {
      window.localStorage.setItem(legacyStorageKey(storeId), fromSession);
      window.sessionStorage.removeItem(legacyStorageKey(storeId));
      return fromSession;
    }
  } catch {
    return null;
  }
  return null;
}

function readMultiRaw(storeId: string): string | null {
  if (!storeId || typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(multiStorageKey(storeId));
  } catch {
    return null;
  }
}

function parseDraft(raw: string): RestockSheetDraft | null {
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const lines = Array.isArray(parsed.sheetLines)
      ? parsed.sheetLines
          .filter(isDraftRow)
          .map((row) => ({
            ...row,
            // Migrate older N/A drafts to GST-free now that only two options exist.
            taxType: (row as unknown as { taxType: string }).taxType === "NotApplicable"
              ? "GstFree" as const
              : row.taxType,
            taxAmount: typeof row.taxAmount === "string" ? row.taxAmount : "",
          }))
      : [];
    return {
      sheetLines: lines,
      globalSupplierName: typeof parsed.globalSupplierName === "string" ? parsed.globalSupplierName : "",
      globalInvoiceNumber: typeof parsed.globalInvoiceNumber === "string" ? parsed.globalInvoiceNumber : "",
    };
  } catch {
    return null;
  }
}

function isUsefulDraft(draft: RestockSheetDraft): boolean {
  return (
    draft.sheetLines.length > 0 ||
    draft.globalSupplierName.trim().length > 0 ||
    draft.globalInvoiceNumber.trim().length > 0
  );
}

function parseRecord(value: unknown): RestockSheetDraftRecord | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  if (typeof row.id !== "string" || typeof row.name !== "string" || typeof row.savedAt !== "number") {
    return null;
  }
  const draft = parseDraft(JSON.stringify(row));
  if (!draft || !isUsefulDraft(draft)) return null;
  return {
    ...draft,
    id: row.id,
    name: row.name,
    savedAt: row.savedAt,
  };
}

function readRecords(storeId: string): RestockSheetDraftRecord[] {
  const raw = readMultiRaw(storeId);
  let records: RestockSheetDraftRecord[] = [];
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        records = parsed.map(parseRecord).filter((r): r is RestockSheetDraftRecord => r !== null);
      }
    } catch {
      records = [];
    }
  }

  const legacyRaw = readLegacyRaw(storeId);
  const legacy = legacyRaw ? parseDraft(legacyRaw) : null;
  if (legacy && isUsefulDraft(legacy) && records.length === 0) {
    const migrated = createRecord(legacy, records);
    records = [migrated];
    writeRecords(storeId, records);
    clearLegacyDraft(storeId);
  }

  return records.sort((a, b) => b.savedAt - a.savedAt);
}

function writeRecords(storeId: string, records: RestockSheetDraftRecord[]): boolean {
  if (!storeId || typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(multiStorageKey(storeId), JSON.stringify(records));
    return true;
  } catch {
    return false;
  }
}

function clearLegacyDraft(storeId: string) {
  if (!storeId || typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(legacyStorageKey(storeId));
    window.sessionStorage.removeItem(legacyStorageKey(storeId));
  } catch {
    // ignore
  }
}

function sanitizeBaseName(value: string): string {
  const cleaned = value.trim().replace(/\s+/g, " ");
  return cleaned.length > 0 ? cleaned : "Draft";
}

function nextDraftName(draft: RestockSheetDraft, records: RestockSheetDraftRecord[]): string {
  const base = sanitizeBaseName(draft.globalSupplierName || "Draft");
  const sameSupplier = records.filter(
    (record) => record.globalSupplierName.trim().toLowerCase() === draft.globalSupplierName.trim().toLowerCase()
  );
  return `${base}${sameSupplier.length + 1}`;
}

function createRecord(draft: RestockSheetDraft, records: RestockSheetDraftRecord[]): RestockSheetDraftRecord {
  return {
    ...draft,
    id: crypto.randomUUID(),
    name: nextDraftName(draft, records),
    savedAt: Date.now(),
  };
}

export function listRestockDrafts(storeId: string): RestockSheetDraftSummary[] {
  return readRecords(storeId).map((record) => ({
    id: record.id,
    name: record.name,
    supplierName: record.globalSupplierName,
    invoiceNumber: record.globalInvoiceNumber,
    lineCount: record.sheetLines.length,
    savedAt: record.savedAt,
  }));
}

export function loadRestockDraft(storeId: string, draftId?: string): RestockSheetDraftRecord | null {
  const records = readRecords(storeId);
  const record = draftId ? records.find((item) => item.id === draftId) : records[0];
  return record ?? null;
}

export function saveRestockDraft(
  storeId: string,
  draft: RestockSheetDraft,
  draftId?: string | null
): RestockSheetDraftRecord | null {
  if (!storeId || typeof window === "undefined") return null;
  if (draft.sheetLines.length === 0) return null;

  const records = readRecords(storeId);
  const existingIndex = draftId ? records.findIndex((record) => record.id === draftId) : -1;
  const record =
    existingIndex >= 0
      ? {
          ...records[existingIndex],
          ...draft,
          savedAt: Date.now(),
        }
      : createRecord(draft, records);

  const nextRecords =
    existingIndex >= 0
      ? records.map((item, index) => (index === existingIndex ? record : item))
      : [record, ...records];

  if (!writeRecords(storeId, nextRecords)) return null;
  clearLegacyDraft(storeId);
  return record;
}

export function clearRestockDraft(storeId: string, draftId?: string | null) {
  if (!storeId || typeof window === "undefined") return;
  if (!draftId) {
    try {
      window.localStorage.removeItem(multiStorageKey(storeId));
      clearLegacyDraft(storeId);
    } catch {
      // ignore
    }
    return;
  }

  const records = readRecords(storeId).filter((record) => record.id !== draftId);
  writeRecords(storeId, records);
}

export function hasRestockDraft(storeId: string): boolean {
  return listRestockDrafts(storeId).length > 0;
}

/*
 * Backwards-compatible helpers above intentionally keep the old function names:
 * - loadRestockDraft(storeId) now returns the most recently saved draft record.
 * - saveRestockDraft(storeId, draft) creates Supplier1/Supplier2 style draft records.
 * - saveRestockDraft(storeId, draft, draftId) updates an existing draft.
 * - clearRestockDraft(storeId, draftId) deletes one draft; without draftId deletes all.
 */
