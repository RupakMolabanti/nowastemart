import { normalizeProductName } from "./productSearchDisplay";
import type { RestockTaxType } from "./restockExport";

const STORAGE_PREFIX = "nowastemart:restock-invoice-import:";
export const INVOICE_IMPORT_TTL_MS = 3 * 60 * 60 * 1000; // 3 hours

export type StagedInvoiceLine = {
  id: string;
  cleanedName: string;
  rawName: string;
  quantity: number;
  unitCost: number;
  lineTotal: number;
  isFree: boolean;
  taxType: RestockTaxType;
  /** Null when the invoice did not state a GST dollar amount. */
  taxAmount: number | null;
  matchedProductId: string | null;
  matchedBarcode: string | null;
  matchedName: string | null;
  supplierCode: string | null;
  /** yyyy-MM-dd when present on the invoice / pack-slip merge. */
  expiryDate?: string | null;
  used: boolean;
};

export type StagedInvoiceImport = {
  storeId: string;
  supplierName: string;
  invoiceNumber: string;
  parserUsed: string;
  importedAt: number;
  expiresAt: number;
  lines: StagedInvoiceLine[];
};

function storageKey(storeId: string) {
  return `${STORAGE_PREFIX}${storeId}`;
}

function isStagedLine(value: unknown): value is StagedInvoiceLine {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  const taxOk =
    row.taxType === undefined ||
    row.taxType === "Gst" ||
    row.taxType === "GstFree";
  const taxAmountOk =
    row.taxAmount === undefined ||
    row.taxAmount === null ||
    (typeof row.taxAmount === "number" && Number.isFinite(row.taxAmount));
  return (
    typeof row.id === "string" &&
    typeof row.cleanedName === "string" &&
    typeof row.rawName === "string" &&
    typeof row.quantity === "number" &&
    typeof row.unitCost === "number" &&
    typeof row.lineTotal === "number" &&
    typeof row.isFree === "boolean" &&
    taxOk &&
    taxAmountOk &&
    (row.matchedProductId === null || typeof row.matchedProductId === "string") &&
    (row.matchedBarcode === null || typeof row.matchedBarcode === "string") &&
    (row.matchedName === null || typeof row.matchedName === "string") &&
    (row.supplierCode === null || typeof row.supplierCode === "string") &&
    typeof row.used === "boolean"
  );
}

function parseImport(raw: string): StagedInvoiceImport | null {
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (typeof parsed.storeId !== "string") return null;
    if (typeof parsed.supplierName !== "string") return null;
    if (typeof parsed.invoiceNumber !== "string") return null;
    if (typeof parsed.parserUsed !== "string") return null;
    if (typeof parsed.importedAt !== "number") return null;
    if (typeof parsed.expiresAt !== "number") return null;
    if (!Array.isArray(parsed.lines)) return null;
    const lines = parsed.lines.filter(isStagedLine).map((line) => ({
      ...line,
      taxType: (line.taxType === "Gst" || line.taxType === "GstFree" ? line.taxType : "GstFree") as RestockTaxType,
      taxAmount:
        typeof line.taxAmount === "number" && Number.isFinite(line.taxAmount) ? line.taxAmount : null,
    }));
    if (lines.length === 0) return null;
    return {
      storeId: parsed.storeId,
      supplierName: parsed.supplierName,
      invoiceNumber: parsed.invoiceNumber,
      parserUsed: parsed.parserUsed,
      importedAt: parsed.importedAt,
      expiresAt: parsed.expiresAt,
      lines,
    };
  } catch {
    return null;
  }
}

export function clearInvoiceImport(storeId: string) {
  if (!storeId || typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(storageKey(storeId));
  } catch {
    // ignore
  }
}

export function loadInvoiceImport(storeId: string): StagedInvoiceImport | null {
  if (!storeId || typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(storageKey(storeId));
    if (!raw) return null;
    const parsed = parseImport(raw);
    if (!parsed || parsed.storeId !== storeId) {
      clearInvoiceImport(storeId);
      return null;
    }
    if (Date.now() >= parsed.expiresAt) {
      clearInvoiceImport(storeId);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveInvoiceImport(storeId: string, data: StagedInvoiceImport): boolean {
  if (!storeId || typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(storageKey(storeId), JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function remainingImportMs(data: StagedInvoiceImport, now = Date.now()): number {
  return Math.max(0, data.expiresAt - now);
}

export function formatImportRemaining(ms: number): string {
  const totalMins = Math.ceil(ms / 60_000);
  if (totalMins >= 60) {
    const hours = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  }
  return `${Math.max(1, totalMins)}m`;
}

function tokenize(name: string): string[] {
  return normalizeProductName(name)
    .split(/[\s\-/,.()]+/)
    .filter((t) => t.length >= 3);
}

function scoreName(a: string, b: string): number {
  const tokens = tokenize(a);
  if (tokens.length === 0) return 0;
  const hay = normalizeProductName(b);
  return tokens.reduce((sum, t) => sum + (hay.includes(t) ? 1 : 0), 0);
}

export type ProductMatchHint = {
  productId?: string;
  name?: string;
  barcode?: string;
};

/** Find the best unused staged invoice line for a scanned/catalog product. */
export function findStagedLineForProduct(
  staging: StagedInvoiceImport,
  product: ProductMatchHint
): StagedInvoiceLine | null {
  const unused = staging.lines.filter((l) => !l.used);
  if (unused.length === 0) return null;

  const productId = (product.productId ?? "").trim();
  if (productId) {
    const byId = unused.find((l) => l.matchedProductId === productId);
    if (byId) return byId;
  }

  const barcode = (product.barcode ?? "").trim();
  if (barcode) {
    const byBarcode = unused.find(
      (l) => l.matchedBarcode && l.matchedBarcode.toLowerCase() === barcode.toLowerCase()
    );
    if (byBarcode) return byBarcode;
  }

  const productName = (product.name ?? "").trim();
  if (!productName) return null;

  const normalized = normalizeProductName(productName);
  const exact = unused.find(
    (l) =>
      normalizeProductName(l.cleanedName) === normalized ||
      (l.matchedName && normalizeProductName(l.matchedName) === normalized)
  );
  if (exact) return exact;

  const tokens = tokenize(productName);
  if (tokens.length === 0) return null;
  const minScore = Math.min(2, tokens.length);

  let best: StagedInvoiceLine | null = null;
  let bestScore = 0;
  for (const line of unused) {
    const score = Math.max(
      scoreName(productName, line.cleanedName),
      line.matchedName ? scoreName(productName, line.matchedName) : 0,
      scoreName(line.cleanedName, productName)
    );
    if (score > bestScore) {
      bestScore = score;
      best = line;
    }
  }

  return bestScore >= minScore ? best : null;
}

export function markStagedLineUsed(
  staging: StagedInvoiceImport,
  lineId: string
): StagedInvoiceImport {
  return {
    ...staging,
    lines: staging.lines.map((l) => (l.id === lineId ? { ...l, used: true } : l)),
  };
}

export function unusedImportCount(staging: StagedInvoiceImport): number {
  return staging.lines.filter((l) => !l.used).length;
}
