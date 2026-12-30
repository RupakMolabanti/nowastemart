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
  /** Barcode printed on the invoice, when the reader found one. */
  barcode?: string | null;
  matchStatus?: string | null;
  /** yyyy-MM-dd when present on the invoice / pack-slip merge. */
  expiryDate?: string | null;
  /** 1-based product line on the invoice, in the order it was read. */
  sourceLine?: number;
  /** Quantity printed on the invoice, before the amount check. */
  printedQuantity?: number | null;
  /** Why this receive quantity and cost were chosen. */
  quantityReason?: string | null;
  /** True when quantity and cost need checking before save. */
  needsReview?: boolean;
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
    const lines = parsed.lines.filter(isStagedLine).map((line, index) => ({
      ...line,
      taxType: (line.taxType === "Gst" || line.taxType === "GstFree" ? line.taxType : "GstFree") as RestockTaxType,
      taxAmount:
        typeof line.taxAmount === "number" && Number.isFinite(line.taxAmount) ? line.taxAmount : null,
      sourceLine: invoiceSourceLineNumber(line.sourceLine) ?? index + 1,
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

function packSize(name: string): number | null {
  const text = normalizeProductName(name);
  const half = text.match(/(\d+)\s*\/\s*(\d+)\s*(l|lt|ltr|litre|liter)\b/);
  if (half) {
    const den = Number(half[2]);
    if (den > 0) return (Number(half[1]) / den) * 1000;
  }
  const match = text.match(/(\d+(?:\.\d+)?)\s*(kg|g|gm|ml|l|lt|ltr|litre|liter)\b/);
  if (!match) return null;
  const value = Number(match[1]);
  if (!Number.isFinite(value) || value <= 0) return null;
  if (match[2] === "kg") return value * 1000;
  if (match[2] === "g" || match[2] === "gm" || match[2] === "ml") return value;
  return value * 1000;
}

function sizesConflict(left: string, right: string): boolean {
  const a = packSize(left);
  const b = packSize(right);
  if (a == null || b == null) return false;
  const larger = Math.max(a, b);
  return larger > 0 && Math.abs(a - b) / larger > 0.15;
}

function distinctiveWords(name: string): string[] {
  return normalizeProductName(name)
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length >= 6 && !/^\d+$/.test(word));
}

function wordsClose(left: string, right: string): boolean {
  if (left === right || left.includes(right) || right.includes(left)) return true;
  if (left.length < 5 || right.length < 5) return false;
  return editDistance(left, right) <= 1;
}

function editDistance(left: string, right: string): number {
  const prev = Array.from({ length: right.length + 1 }, (_, i) => i);
  for (let i = 1; i <= left.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= right.length; j++) {
      const nextDiag = prev[j];
      const cost = left[i - 1] === right[j - 1] ? 0 : 1;
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + cost);
      diag = nextDiag;
    }
  }
  return prev[right.length];
}

function namesConflict(productName: string, invoiceName: string): boolean {
  if (sizesConflict(productName, invoiceName)) return true;
  const productWords = distinctiveWords(productName);
  const invoiceWords = distinctiveWords(invoiceName);
  if (productWords.length === 0 || invoiceWords.length === 0) return false;
  const productOnly = productWords.some((word) => !invoiceWords.some((other) => wordsClose(word, other)));
  const invoiceOnly = invoiceWords.some((word) => !productWords.some((other) => wordsClose(word, other)));
  return productOnly && invoiceOnly;
}

function lineConflictsWithProduct(line: StagedInvoiceLine, productName: string): boolean {
  if (!productName.trim()) return false;
  const invoiceName = line.cleanedName || line.rawName || "";
  if (namesConflict(productName, invoiceName)) return true;
  if (line.matchedName && namesConflict(productName, line.matchedName)) return true;
  return false;
}

function scoreName(a: string, b: string): number {
  const tokens = tokenize(a);
  if (tokens.length === 0) return 0;
  const hay = normalizeProductName(b);
  return tokens.reduce((sum, t) => sum + (hay.includes(t) ? 1 : 0), 0);
}

/** Prefer short invoice phrases contained in the scanned product name (e.g. "rice" → "Basmati Rice 5kg"). */
function containmentScore(productName: string, invoiceName: string): number {
  const product = normalizeProductName(productName);
  const invoice = normalizeProductName(invoiceName);
  if (!product || !invoice) return 0;
  if (product === invoice) return 100;
  if (invoice.length >= 3 && product.includes(invoice)) return 50 + Math.min(invoice.length, 20);
  if (product.length >= 3 && invoice.includes(product)) return 40;
  return 0;
}

export type ProductMatchHint = {
  productId?: string;
  name?: string;
  barcode?: string;
};

export type StagedLineMatch = {
  line: StagedInvoiceLine;
  quality: "exact" | "best_match";
};

/** Find the best unused staged invoice line for a scanned/catalog product. */
export function findStagedLineForProduct(
  staging: StagedInvoiceImport,
  product: ProductMatchHint
): StagedInvoiceLine | null {
  return findStagedLineMatchForProduct(staging, product)?.line ?? null;
}

/**
 * Same as findStagedLineForProduct, but reports whether the name match was exact or closest.
 * Used when scanning barcodes after staging an invoice (one-by-one map).
 */
export function findStagedLineMatchForProduct(
  staging: StagedInvoiceImport,
  product: ProductMatchHint
): StagedLineMatch | null {
  const unused = staging.lines.filter((l) => !l.used);
  if (unused.length === 0) return null;

  const productName = (product.name ?? "").trim();
  const compatible = unused.filter((line) => !lineConflictsWithProduct(line, productName));
  if (compatible.length === 0) return null;

  const productId = (product.productId ?? "").trim();
  if (productId) {
    const byId = compatible.find((l) => l.matchedProductId === productId);
    if (byId) return { line: byId, quality: "exact" };
  }

  const barcode = (product.barcode ?? "").trim();
  if (barcode) {
    const byBarcode = compatible.find((l) => {
      const catalogBarcode = (l.matchedBarcode ?? "").trim().toLowerCase();
      const invoiceBarcode = (l.barcode ?? "").trim().toLowerCase();
      const scanned = barcode.toLowerCase();
      return (catalogBarcode && catalogBarcode === scanned) || (invoiceBarcode && invoiceBarcode === scanned);
    });
    if (byBarcode) return { line: byBarcode, quality: "exact" };
  }

  if (!productName) return null;

  const normalized = normalizeProductName(productName);
  const exact = compatible.find(
    (l) =>
      normalizeProductName(l.cleanedName) === normalized ||
      (l.matchedName && normalizeProductName(l.matchedName) === normalized)
  );
  if (exact) return { line: exact, quality: "exact" };

  let best: StagedInvoiceLine | null = null;
  let bestScore = 0;
  for (const line of compatible) {
    const tokenScore = Math.max(
      scoreName(productName, line.cleanedName),
      line.matchedName ? scoreName(productName, line.matchedName) : 0,
      scoreName(line.cleanedName, productName),
      line.matchedName ? scoreName(line.matchedName, productName) : 0
    );
    const containScore = Math.max(
      containmentScore(productName, line.cleanedName),
      line.matchedName ? containmentScore(productName, line.matchedName) : 0
    );
    const score = Math.max(tokenScore, containScore);
    if (score > bestScore) {
      bestScore = score;
      best = line;
    }
  }

  if (!best) return null;

  // Accept: strong containment (invoice phrase in product name), or enough token overlap.
  const invoiceLen = normalizeProductName(best.cleanedName).length;
  const minTokenScore = Math.min(2, Math.max(1, tokenize(productName).length));
  const accepted =
    bestScore >= 40 || // containment hit
    (bestScore >= minTokenScore && bestScore > 0) ||
    (invoiceLen >= 3 && invoiceLen <= 12 && bestScore >= 1);

  return accepted ? { line: best, quality: "best_match" } : null;
}

export function markStagedLineUnused(
  staging: StagedInvoiceImport,
  lineId: string
): StagedInvoiceImport {
  return {
    ...staging,
    lines: staging.lines.map((l) => (l.id === lineId ? { ...l, used: false } : l)),
  };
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

/** 1-based invoice product line, or null when the row did not come from an invoice. */
export function invoiceSourceLineNumber(value: unknown): number | null {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  if (!Number.isFinite(n) || n < 1) return null;
  return Math.round(n);
}

/** Shown on the restock sheet so the owner can find this item on the invoice. */
export function formatInvoiceSourceLine(lineNumber: number | null | undefined): string {
  const n = invoiceSourceLineNumber(lineNumber);
  return n ? `~line ${n}` : "";
}
