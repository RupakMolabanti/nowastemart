"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiFetch, formatApiError } from "../../lib/api";
import { formatAud } from "../../lib/currency";
import {
  downloadPosRestockCsv,
  draftRowTotalCost,
  parseAllDraftRows,
  type RestockSheetDraftRow,
  type RestockTaxType,
} from "../../lib/inventory/restockExport";
import {
  clearRestockDraft,
  listRestockDrafts,
  loadRestockDraft,
  saveRestockDraft,
  type RestockSheetDraftSummary,
} from "../../lib/inventory/restockDraftStorage";
import {
  clearInvoiceImport,
  findStagedLineMatchForProduct,
  formatImportRemaining,
  loadInvoiceImport,
  markStagedLineUsed,
  remainingImportMs,
  saveInvoiceImport,
  unusedImportCount,
  type StagedInvoiceImport,
  type StagedInvoiceLine,
  INVOICE_IMPORT_TTL_MS,
} from "../../lib/inventory/invoiceImportStaging";
import {
  loadInvoiceColumnMapping,
  mappingIndexes,
  rolesFromGuess,
  saveInvoiceColumnMapping,
  type InvoiceColumnRole,
} from "../../lib/inventory/invoiceColumnMapping";
import { dedupeProductsByName, displayRestockCode } from "../../lib/inventory/productSearchDisplay";

type ScanResponse = {
  source?: string;
  Source?: string;
  barcode?: string;
  Barcode?: string;
  message?: string;
  Message?: string;
  product?: ProductFields;
  Product?: ProductFields;
  external?: ProductFields;
  External?: ProductFields;
  similarCatalogProducts?: ProductFields[];
  SimilarCatalogProducts?: ProductFields[];
};

type ProductFields = {
  productId?: string;
  ProductId?: string;
  sku?: string;
  Sku?: string;
  stockCode?: string;
  StockCode?: string;
  barcode?: string;
  Barcode?: string;
  name?: string;
  Name?: string;
  category?: string;
  Category?: string;
  unitPrice?: number;
  UnitPrice?: number;
  stockOnHand?: number;
  StockOnHand?: number;
};

type SimilarPrompt = {
  scannedLabel: string;
  barcode: string;
  similar: ProductFields[];
  selectedId: string;
  pendingNew?: {
    name: string;
    category: string;
  };
};

type EanScanPanelProps = {
  storeId: string;
  onReceived?: (message: string) => void;
};

function productIdOf(p: ProductFields) {
  return p.productId ?? p.ProductId ?? "";
}

function defaultSkuFromBarcode(code: string) {
  const digits = code.replace(/\D/g, "");
  return digits.length >= 8 ? digits : "";
}

function catalogScanCode(p: ProductFields) {
  return p.barcode ?? p.Barcode ?? p.stockCode ?? p.StockCode ?? "";
}

export function EanScanPanel({ storeId, onReceived }: EanScanPanelProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const invoiceFileRef = useRef<HTMLInputElement>(null);
  const qtyFocusRef = useRef<string | null>(null);
  const qtyInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const skipDraftDirtyRef = useRef(false);

  const [ean, setEan] = useState("");
  const [loading, setLoading] = useState(false);
  const [invoiceLoading, setInvoiceLoading] = useState(false);
  /** Default: stage invoice for barcode scan fill. Optional: dump all lines into the sheet. */
  const [invoiceImportMode, setInvoiceImportMode] = useState<"scanMap" | "loadSheet">("scanMap");
  const [layoutMapper, setLayoutMapper] = useState<{
    cells: string[][];
    headerRowIndex: number;
    roles: InvoiceColumnRole[];
    fileName: string;
  } | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [hint, setHint] = useState("");

  const [globalSupplierName, setGlobalSupplierName] = useState("");
  const [globalInvoiceNumber, setGlobalInvoiceNumber] = useState("");
  const [suppliers, setSuppliers] = useState<string[]>([]);
  const [newSupplierName, setNewSupplierName] = useState("");
  const [savingSupplier, setSavingSupplier] = useState(false);
  const [nameSearch, setNameSearch] = useState("");
  const [nameSearchResults, setNameSearchResults] = useState<ProductFields[]>([]);
  const [nameSearchLoading, setNameSearchLoading] = useState(false);
  const [similarPrompt, setSimilarPrompt] = useState<SimilarPrompt | null>(null);
  const [sheetLines, setSheetLines] = useState<RestockSheetDraftRow[]>([]);
  const [draftSaved, setDraftSaved] = useState(false);
  const [savedDrafts, setSavedDrafts] = useState<RestockSheetDraftSummary[]>([]);
  const [activeDraftId, setActiveDraftId] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [restockSaveEnabled, setRestockSaveEnabled] = useState(false);
  /** While editing Total, keep local text so typing isn't overwritten by qty×cost. */
  const [totalEdit, setTotalEdit] = useState<{ id: string; value: string } | null>(null);
  const [invoiceImport, setInvoiceImport] = useState<StagedInvoiceImport | null>(null);
  const [importRemainingLabel, setImportRemainingLabel] = useState("");

  const focusScanInput = useCallback(() => {
    window.setTimeout(() => {
      const active = document.activeElement;
      if (active instanceof HTMLElement && active.closest(".restock-panel")) {
        const tag = active.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || tag === "BUTTON") {
          return;
        }
      }
      inputRef.current?.focus();
    }, 0);
  }, []);

  useEffect(() => {
    focusScanInput();
  }, [storeId, focusScanInput]);

  useEffect(() => {
    if (!storeId) {
      setSuppliers([]);
      return;
    }

    let cancelled = false;
    void apiFetch(`/api/stores/${storeId}/suppliers`)
      .then(async (res) => {
        if (!res.ok || cancelled) return;
        const body = (await res.json().catch(() => [])) as Array<{ name?: string; Name?: string }>;
        if (cancelled || !Array.isArray(body)) return;
        const names = body
          .map((row) => (row.name ?? row.Name ?? "").trim())
          .filter(Boolean)
          .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
        setSuppliers(names);
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [storeId]);

  useEffect(() => {
    let cancelled = false;
    const draft = loadRestockDraft(storeId);
    const drafts = listRestockDrafts(storeId);
    skipDraftDirtyRef.current = true;
    setSavedDrafts(drafts);
    setActiveDraftId(draft?.id ?? null);
    setSheetLines(draft?.sheetLines ?? []);
    setGlobalSupplierName(draft?.globalSupplierName ?? "");
    setGlobalInvoiceNumber(draft?.globalInvoiceNumber ?? "");
    setDraftSaved(Boolean(draft?.sheetLines.length));
    if (draft?.sheetLines.length) {
      setHint(`Restored ${draft.sheetLines.length} saved line(s). Export or save to catalog when ready.`);
    } else {
      setHint("");
    }
    const readyTimer = window.setTimeout(() => {
      if (!cancelled) skipDraftDirtyRef.current = false;
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(readyTimer);
    };
  }, [storeId]);

  useEffect(() => {
    const staged = loadInvoiceImport(storeId);
    const draftSupplier = globalSupplierName.trim().toLowerCase();
    if (
      staged &&
      staged.supplierName.trim() &&
      draftSupplier &&
      staged.supplierName.trim().toLowerCase() !== draftSupplier
    ) {
      clearInvoiceImport(storeId);
      setInvoiceImport(null);
      setImportRemainingLabel("");
      return;
    }
    setInvoiceImport(staged);
    if (staged) {
      setImportRemainingLabel(formatImportRemaining(remainingImportMs(staged)));
    } else {
      setImportRemainingLabel("");
    }
  }, [storeId, globalSupplierName]);

  useEffect(() => {
    if (!invoiceImport) {
      setImportRemainingLabel("");
      return;
    }
    const tick = () => {
      const latest = loadInvoiceImport(storeId);
      if (!latest) {
        setInvoiceImport(null);
        setImportRemainingLabel("");
        setHint("Invoice import expired after 3 hours and was cleared.");
        return;
      }
      setInvoiceImport(latest);
      setImportRemainingLabel(formatImportRemaining(remainingImportMs(latest)));
    };
    tick();
    const timer = window.setInterval(tick, 30_000);
    return () => window.clearInterval(timer);
  }, [storeId, invoiceImport?.expiresAt]);

  useEffect(() => {
    if (skipDraftDirtyRef.current) return;
    setDraftSaved(false);
  }, [sheetLines, globalSupplierName, globalInvoiceNumber]);

  useEffect(() => {
    void apiFetch("/api/profile")
      .then(async (res) => {
        if (!res.ok) return;
        const body = (await res.json()) as Record<string, unknown>;
        const enabled = body.restockSaveToDatabaseEnabled ?? body.RestockSaveToDatabaseEnabled;
        setRestockSaveEnabled(Boolean(enabled));
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    const rowId = qtyFocusRef.current;
    if (!rowId) return;
    qtyFocusRef.current = null;
    window.setTimeout(() => {
      qtyInputRefs.current[rowId]?.focus();
      qtyInputRefs.current[rowId]?.select();
    }, 0);
  }, [sheetLines]);

  function clearSheet() {
    setSheetLines([]);
    setActiveDraftId(null);
    setDraftSaved(false);
    setHint("");
  }

  function removeActiveDraftAfterFinish() {
    if (activeDraftId) {
      clearRestockDraft(storeId, activeDraftId);
    }
    setActiveDraftId(null);
    setDraftSaved(false);
    refreshSavedDrafts();
  }

  function refreshSavedDrafts() {
    setSavedDrafts(listRestockDrafts(storeId));
  }

  function loadSavedDraft(draftId: string) {
    const draft = loadRestockDraft(storeId, draftId);
    if (!draft) {
      refreshSavedDrafts();
      setError("Saved draft was not found on this device.");
      return;
    }
    skipDraftDirtyRef.current = true;
    // Set supplier first without clearing sheet (handleSupplierChange would wipe lines).
    const supplier = draft.globalSupplierName.trim();
    if (supplier) {
      setSuppliers((prev) => {
        if (prev.some((s) => s.toLowerCase() === supplier.toLowerCase())) return prev;
        return [...prev, supplier].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
      });
    }
    setGlobalSupplierName(draft.globalSupplierName);
    setGlobalInvoiceNumber(draft.globalInvoiceNumber);
    setSheetLines(draft.sheetLines);
    setActiveDraftId(draft.id);
    setDraftSaved(true);
    setError("");
    setSuccess(
      `Loaded draft “${draft.name}”` +
        (supplier ? ` for ${supplier}` : "") +
        ` (${draft.sheetLines.length} line${draft.sheetLines.length === 1 ? "" : "s"}).`
    );
    window.setTimeout(() => {
      skipDraftDirtyRef.current = false;
    }, 0);
  }

  function deleteSavedDraft(draftId: string, event?: React.MouseEvent) {
    event?.stopPropagation();
    if (!draftId) return;
    clearRestockDraft(storeId, draftId);
    if (activeDraftId === draftId) {
      setActiveDraftId(null);
      setDraftSaved(false);
    }
    refreshSavedDrafts();
    setSuccess("Saved draft removed.");
  }

  async function saveNewSupplier() {
    if (!storeId) return;
    const name = newSupplierName.trim();
    if (!name) {
      setError("Enter a supplier name to add.");
      return;
    }

    setSavingSupplier(true);
    setError("");
    try {
      const res = await apiFetch(`/api/stores/${storeId}/suppliers`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        setError(formatApiError(body, "Could not save supplier."));
        return;
      }

      const savedName = String(body.name ?? body.Name ?? name).trim();
      setSuppliers((prev) => {
        if (prev.some((s) => s.toLowerCase() === savedName.toLowerCase())) return prev;
        return [...prev, savedName].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
      });
      handleSupplierChange(savedName);
      setNewSupplierName("");
      setSuccess(`Supplier “${savedName}” saved to the list.`);
    } catch {
      setError("Could not save supplier.");
    } finally {
      setSavingSupplier(false);
    }
  }

  function saveDraft() {
    if (!storeId) return;
    if (sheetLines.length === 0) {
      setError("Add at least one product before saving a draft.");
      return;
    }
    const saved = saveRestockDraft(
      storeId,
      {
        sheetLines,
        globalSupplierName,
        globalInvoiceNumber,
      },
      activeDraftId
    );
    if (!saved) {
      setError("Could not save draft on this device. Try again, or export now.");
      return;
    }
    setActiveDraftId(saved.id);
    refreshSavedDrafts();
    setDraftSaved(true);
    setError("");
    setSuccess(
      `Draft “${saved.name}” saved (${sheetLines.length} line${sheetLines.length === 1 ? "" : "s"}). It stays here until you export or save to catalog.`
    );
  }

  function createDraftRow(
    mode: RestockSheetDraftRow["mode"],
    barcode: string,
    fields: Partial<RestockSheetDraftRow> & Pick<RestockSheetDraftRow, "name">
  ): RestockSheetDraftRow {
    const trimmedBarcode = barcode.trim();
    return {
      id: crypto.randomUUID(),
      mode,
      barcode: trimmedBarcode,
      stockCode: fields.stockCode ?? "",
      name: fields.name,
      sku: fields.sku ?? defaultSkuFromBarcode(trimmedBarcode),
      category: fields.category ?? "",
      unitPrice: fields.unitPrice ?? "",
      unitCostPrice: fields.unitCostPrice ?? "",
      taxType: fields.taxType ?? "GstFree",
      taxAmount: fields.taxAmount ?? "",
      quantityToAdd: fields.quantityToAdd ?? "",
      expiryDate: fields.expiryDate ?? "",
      catalogProductId: fields.catalogProductId ?? null,
      currentStock: fields.currentStock ?? 0,
      similarBypassed: fields.similarBypassed,
      invoiceNameMatch: fields.invoiceNameMatch,
      invoiceLineName: fields.invoiceLineName,
    };
  }

  function appendRow(row: RestockSheetDraftRow) {
    setSheetLines((prev) => [...prev, row]);
    qtyFocusRef.current = row.id;
    setError("");
    setSuccess("");
  }

  type InvoiceParseLine = {
    cleanedName?: string;
    CleanedName?: string;
    rawName?: string;
    RawName?: string;
    receivedUnits?: number;
    ReceivedUnits?: number;
    unitCost?: number;
    UnitCost?: number;
    lineTotal?: number;
    LineTotal?: number;
    isFree?: boolean;
    IsFree?: boolean;
    matchStatus?: string;
    MatchStatus?: string;
    matchedProductId?: string;
    MatchedProductId?: string;
    matchedProductName?: string;
    MatchedProductName?: string;
    matchedBarcode?: string;
    MatchedBarcode?: string;
    matchedStockCode?: string;
    MatchedStockCode?: string;
    matchedSku?: string;
    MatchedSku?: string;
    matchedCategory?: string;
    MatchedCategory?: string;
    matchedUnitPrice?: number;
    MatchedUnitPrice?: number;
    matchedStockOnHand?: number;
    MatchedStockOnHand?: number;
    supplierCode?: string;
    SupplierCode?: string;
    taxType?: string | null;
    TaxType?: string | null;
  taxAmount?: number | string | null;
  TaxAmount?: number | string | null;
  expiryDate?: string | null;
  ExpiryDate?: string | null;
};

  function taxTypeFromInvoiceLine(line: InvoiceParseLine): RestockTaxType {
    const raw = (line.taxType ?? line.TaxType ?? "").trim();
    if (!raw) return "GstFree";
    const n = raw.toLowerCase().replace(/[\s_-]+/g, "");
    if (n === "gst" || n === "taxable" || n === "tax") return "Gst";
    if (n.includes("free") || n.includes("exempt") || n === "gstfree") return "GstFree";
    if (raw === "Gst") return "Gst";
    if (raw === "GstFree") return "GstFree";
    return "GstFree";
  }

  /** Empty string when invoice did not state a GST dollar amount. */
  function taxAmountFromInvoiceLine(line: InvoiceParseLine): string {
    const raw = line.taxAmount ?? line.TaxAmount;
    if (raw == null || raw === "") return "";
    const n = typeof raw === "number" ? raw : Number(String(raw).replace(/[$,\s]/g, ""));
    if (!Number.isFinite(n) || n < 0) return "";
    return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, "");
  }

  /** HTML date input value (yyyy-MM-dd) from invoice expiry / BBD. */
  function expiryDateFromInvoiceLine(line: InvoiceParseLine): string {
    const raw = (line.expiryDate ?? line.ExpiryDate ?? "").toString().trim();
    if (!raw) return "";
    // Already ISO date or date-time from API DateOnly.
    const iso = raw.match(/^(\d{4}-\d{2}-\d{2})/);
    if (iso) return iso[1];
    const dmy = raw.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
    if (dmy) {
      const dd = dmy[1].padStart(2, "0");
      const mm = dmy[2].padStart(2, "0");
      return `${dmy[3]}-${mm}-${dd}`;
    }
    return "";
  }

  type InvoiceParseResponse = {
    supplierHint?: string;
    SupplierHint?: string;
    invoiceNumber?: string;
    InvoiceNumber?: string;
    parserUsed?: string;
    ParserUsed?: string;
    lines?: InvoiceParseLine[];
    Lines?: InvoiceParseLine[];
    warnings?: string[];
    Warnings?: string[];
    title?: string;
    Title?: string;
  };

  function draftRowFromInvoiceLine(line: InvoiceParseLine): StagedInvoiceLine {
    const cleaned = (line.cleanedName ?? line.CleanedName ?? line.rawName ?? line.RawName ?? "").trim();
    const qty = Number(line.receivedUnits ?? line.ReceivedUnits ?? 0);
    const unitCost = Number(line.unitCost ?? line.UnitCost ?? 0);
    const lineTotal = Number(line.lineTotal ?? line.LineTotal ?? 0);
    return {
      id: crypto.randomUUID(),
      cleanedName: cleaned,
      rawName: (line.rawName ?? line.RawName ?? cleaned).trim(),
      quantity: Number.isFinite(qty) ? qty : 0,
      unitCost: Number.isFinite(unitCost) ? unitCost : 0,
      lineTotal: Number.isFinite(lineTotal) ? lineTotal : 0,
      isFree: Boolean(line.isFree ?? line.IsFree),
      taxType: taxTypeFromInvoiceLine(line),
      taxAmount: (() => {
        const raw = taxAmountFromInvoiceLine(line);
        if (!raw) return null;
        const n = Number(raw);
        return Number.isFinite(n) ? n : null;
      })(),
      matchedProductId: (line.matchedProductId ?? line.MatchedProductId ?? null) || null,
      matchedBarcode: (line.matchedBarcode ?? line.MatchedBarcode ?? null) || null,
      matchedName: (line.matchedProductName ?? line.MatchedProductName ?? null) || null,
      supplierCode: (line.supplierCode ?? line.SupplierCode ?? null) || null,
      expiryDate: expiryDateFromInvoiceLine(line) || null,
      used: false,
    };
  }

  function sheetRowFromInvoiceLine(line: InvoiceParseLine): RestockSheetDraftRow {
    const barcode = (line.matchedBarcode ?? line.MatchedBarcode ?? "").trim();
    const invoiceName = (
      line.cleanedName ??
      line.CleanedName ??
      line.rawName ??
      line.RawName ??
      ""
    ).trim();
    const matchedName = (line.matchedProductName ?? line.MatchedProductName ?? "").trim();
    const name = matchedName || invoiceName;
    const qty = Number(line.receivedUnits ?? line.ReceivedUnits ?? 0);
    const unitCost = Number(line.unitCost ?? line.UnitCost ?? 0);
    const unitPrice = Number(line.matchedUnitPrice ?? line.MatchedUnitPrice ?? 0);
    const stockOnHand = Number(line.matchedStockOnHand ?? line.MatchedStockOnHand ?? 0);
    const matchedStockCode = (line.matchedStockCode ?? line.MatchedStockCode ?? "").trim();
    const supplierCode = (line.supplierCode ?? line.SupplierCode ?? "").trim();
    const sku = (line.matchedSku ?? line.MatchedSku ?? "").trim();
    const category = (line.matchedCategory ?? line.MatchedCategory ?? "").trim();
    const productId = (line.matchedProductId ?? line.MatchedProductId ?? "").trim();
    const isMatched = Boolean(productId);
    const stockCode = matchedStockCode || (!isMatched ? supplierCode : "");
    const rawStatus = (line.matchStatus ?? line.MatchStatus ?? "").toLowerCase();
    const invoiceNameMatch: RestockSheetDraftRow["invoiceNameMatch"] =
      !isMatched
        ? undefined
        : rawStatus === "best_match"
          ? "best_match"
          : "exact";

    // Unmatched invoice items are new catalog products — owner must enter barcode/stock code.
    return createDraftRow(isMatched ? "receive" : "new", barcode, {
      name: name || "Invoice line",
      stockCode,
      sku: sku || defaultSkuFromBarcode(barcode),
      category,
      unitPrice: Number.isFinite(unitPrice) && unitPrice > 0 ? String(unitPrice) : "",
      unitCostPrice: Number.isFinite(unitCost) && unitCost >= 0 ? String(unitCost) : "",
      taxType: taxTypeFromInvoiceLine(line),
      taxAmount: taxAmountFromInvoiceLine(line),
      quantityToAdd: Number.isFinite(qty) && qty > 0 ? String(qty) : "",
      expiryDate: expiryDateFromInvoiceLine(line),
      catalogProductId: productId || null,
      currentStock: Number.isFinite(stockOnHand) ? stockOnHand : 0,
      ...(invoiceNameMatch === "best_match"
        ? { invoiceNameMatch, invoiceLineName: invoiceName || undefined }
        : invoiceNameMatch === "exact"
          ? { invoiceNameMatch }
          : {}),
    });
  }

  function loadStagedLinesIntoSheet(lines: StagedInvoiceLine[], clearImport: boolean) {
    if (lines.length === 0) {
      setError("No invoice lines left to load.");
      return;
    }
    const rows = lines.map((line) => {
      const barcode = (line.matchedBarcode ?? "").trim();
      const isMatched = Boolean(line.matchedProductId);
      return createDraftRow(isMatched ? "receive" : "new", barcode, {
        name: (line.matchedName ?? line.cleanedName ?? line.rawName ?? "Invoice line").trim(),
        stockCode: isMatched ? "" : (line.supplierCode ?? "").trim(),
        unitCostPrice: String(line.unitCost ?? 0),
        taxType: line.taxType ?? "GstFree",
        taxAmount: line.taxAmount == null ? "" : String(line.taxAmount),
        quantityToAdd: String(line.quantity ?? 0),
        expiryDate: line.expiryDate ?? "",
        catalogProductId: line.matchedProductId,
      });
    });
    setSheetLines((prev) => [...prev, ...rows]);
    if (clearImport) {
      clearStagedInvoice();
    }
    setSuccess(
      `Loaded ${rows.length} invoice line${rows.length === 1 ? "" : "s"} into the sheet. Review qty, cost, tax, and expiry before saving.`
    );
    setHint(
      "Unmatched lines are marked New — enter barcode and stock code, then set expiry before saving."
    );
    setError("");
  }

  function clearStagedInvoice(message?: string) {
    clearInvoiceImport(storeId);
    setInvoiceImport(null);
    setImportRemainingLabel("");
    if (message) setHint(message);
  }

  function handleSupplierChange(next: string) {
    const prev = globalSupplierName.trim().toLowerCase();
    const nextNorm = next.trim().toLowerCase();
    const assigningFirstSupplier = !prev && Boolean(nextNorm);
    const switchingNamedSuppliers = Boolean(prev) && Boolean(nextNorm) && prev !== nextNorm;

    if (invoiceImport) {
      const bound = invoiceImport.supplierName.trim().toLowerCase();
      // First supplier pick (or unbound import): keep the staged scan and attach the supplier.
      if (assigningFirstSupplier || !bound) {
        if (nextNorm && bound !== nextNorm) {
          const updated = { ...invoiceImport, supplierName: next.trim() };
          saveInvoiceImport(storeId, updated);
          setInvoiceImport(updated);
        }
      } else if (bound !== nextNorm) {
        clearStagedInvoice("Invoice import cleared because the supplier changed.");
      }
    }

    // Only wipe the sheet when moving from one named supplier to a different one.
    // Empty → supplier (or supplier → empty) must keep scanned lines.
    if (switchingNamedSuppliers) {
      const hadLines = sheetLines.length > 0;
      if (hadLines && storeId) {
        // Preserve work under the previous supplier before clearing.
        saveRestockDraft(
          storeId,
          {
            sheetLines,
            globalSupplierName,
            globalInvoiceNumber,
          },
          activeDraftId
        );
        refreshSavedDrafts();
      }
      setSheetLines([]);
      setGlobalInvoiceNumber("");
      setActiveDraftId(null);
      setDraftSaved(false);
      if (hadLines) {
        setHint(
          "Sheet cleared for the new supplier. Your previous lines were saved under Saved drafts."
        );
      }
    } else {
      const activeDraft = activeDraftId ? savedDrafts.find((draft) => draft.id === activeDraftId) : null;
      if (
        activeDraft &&
        activeDraft.supplierName.trim().toLowerCase() !== nextNorm
      ) {
        setActiveDraftId(null);
        setDraftSaved(false);
      }
      if (assigningFirstSupplier && sheetLines.length > 0) {
        setHint(`Supplier set to ${next.trim()}. Your scanned lines were kept.`);
      }
    }

    setGlobalSupplierName(next);
  }

  function consumeInvoiceLine(line: StagedInvoiceLine) {
    if (!invoiceImport) return;
    const updated = markStagedLineUsed(invoiceImport, line.id);
    saveInvoiceImport(storeId, updated);
    setInvoiceImport(updated);
  }

  function invoiceFieldsForProduct(
    product: ProductFields,
    scannedBarcode: string
  ): (Partial<RestockSheetDraftRow> & { _invoiceHint?: string }) | null {
    if (!invoiceImport) return null;
    const match = findStagedLineMatchForProduct(invoiceImport, {
      productId: productIdOf(product),
      name: product.name ?? product.Name ?? "",
      barcode: scannedBarcode || product.barcode || product.Barcode || "",
    });
    if (!match || match.line.quantity <= 0) return null;
    const line = match.line;
    consumeInvoiceLine(line);
    const invoiceLabel = (line.cleanedName || line.rawName || "invoice line").trim();
    const productLabel = (product.name ?? product.Name ?? "product").trim();
    const hint =
      match.quality === "exact"
        ? `Mapped to invoice “${invoiceLabel}” — qty ${line.quantity}, cost ${line.unitCost}.`
        : `Closest invoice line “${invoiceLabel}” mapped to scanned “${productLabel}” — qty ${line.quantity}, cost ${line.unitCost}.`;
    return {
      quantityToAdd: String(line.quantity),
      unitCostPrice: String(line.unitCost),
      taxType: line.taxType ?? "GstFree",
      taxAmount: line.taxAmount == null ? "" : String(line.taxAmount),
      expiryDate: line.expiryDate ?? "",
      _invoiceHint: hint,
    };
  }

  async function applyParsedInvoice(body: InvoiceParseResponse) {
    const parsedLines = body.lines ?? body.Lines ?? [];
    if (parsedLines.length === 0) {
      setError("No receivable lines found on this invoice.");
      return;
    }

    const inv = (body.invoiceNumber ?? body.InvoiceNumber ?? "").trim();
    if (inv) setGlobalInvoiceNumber(inv);

    const hintSupplier = (body.supplierHint ?? body.SupplierHint ?? "").trim();
    const boundSupplier = globalSupplierName.trim() || hintSupplier;
    if (hintSupplier && !globalSupplierName.trim()) {
      setGlobalSupplierName(hintSupplier);
    }

    const parser = body.parserUsed ?? body.ParserUsed ?? "invoice";
    const statusOf = (l: InvoiceParseLine) => (l.matchStatus ?? l.MatchStatus ?? "").toLowerCase();
    const exactCount = parsedLines.filter((l) => {
      const s = statusOf(l);
      return s === "exact" || s === "matched";
    }).length;
    const bestMatchCount = parsedLines.filter((l) => statusOf(l) === "best_match").length;
    const matchedCount = exactCount + bestMatchCount;
    const warnings = body.warnings ?? body.Warnings ?? [];

    if (invoiceImportMode === "loadSheet") {
      const rows = parsedLines.map(sheetRowFromInvoiceLine);
      setSheetLines((prev) => [...prev, ...rows]);
      clearInvoiceImport(storeId);
      setInvoiceImport(null);
      setSuccess(
        `Loaded full invoice into sheet: ${rows.length} line${rows.length === 1 ? "" : "s"} from ${parser}` +
          ` (${exactCount} exact, ${bestMatchCount} best-match, ${rows.length - matchedCount} unmatched). Review before saving.`
      );
      setHint(
        bestMatchCount > 0
          ? `${bestMatchCount} line${bestMatchCount === 1 ? "" : "s"} highlighted — exact product name not found, so the closest catalog match was used. Check those rows carefully.`
          : warnings.length > 0
            ? warnings.join(" ")
            : "Full invoice load — unmatched lines need a barcode and stock code, then set expiry and save."
      );
      return;
    }

    const now = Date.now();
    const staged: StagedInvoiceImport = {
      storeId,
      supplierName: boundSupplier,
      invoiceNumber: inv,
      parserUsed: parser,
      importedAt: now,
      expiresAt: now + INVOICE_IMPORT_TTL_MS,
      lines: parsedLines.map(draftRowFromInvoiceLine),
    };
    saveInvoiceImport(storeId, staged);
    setInvoiceImport(staged);
    setImportRemainingLabel(formatImportRemaining(INVOICE_IMPORT_TTL_MS));

    setSuccess(
      `Invoice ready: ${staged.lines.length} line${staged.lines.length === 1 ? "" : "s"} from ${parser}` +
        ` (${matchedCount} catalog-matched). Scan barcodes to pull qty and cost — import expires in 3 hours.`
    );
    setHint(
      warnings.length > 0
        ? warnings.join(" ")
        : "Scan each product barcode. We load the catalog name from the barcode, map it to the closest unused invoice line, and fill qty/cost/tax/expiry from that line."
    );
  }

  function isImageInvoice(file: File) {
    const name = file.name.toLowerCase();
    return (
      name.endsWith(".jpg") ||
      name.endsWith(".jpeg") ||
      name.endsWith(".png") ||
      name.endsWith(".webp") ||
      file.type.startsWith("image/")
    );
  }

  async function extractInvoiceLayout(file: File) {
    const form = new FormData();
    form.append("file", file);
    const supplier = encodeURIComponent(globalSupplierName.trim());
    const res = await apiFetch(
      `/api/inventory/invoice/layout-extract?storeId=${storeId}${supplier ? `&supplierName=${supplier}` : ""}`,
      {
        method: "POST",
        body: form,
      }
    );
    const body = (await res.json().catch(() => ({}))) as Record<string, unknown> & {
      tables?: Array<{ cells?: string[][]; Cells?: string[][]; columnCount?: number; ColumnCount?: number }>;
      Tables?: Array<{ cells?: string[][]; Cells?: string[][]; columnCount?: number; ColumnCount?: number }>;
      suggestedMapping?: Parameters<typeof rolesFromGuess>[1];
      SuggestedMapping?: Parameters<typeof rolesFromGuess>[1];
      detectedParserName?: string | null;
      DetectedParserName?: string | null;
      parserLineCount?: number | null;
      ParserLineCount?: number | null;
    };
    if (!res.ok) {
      setError(formatApiError(body, "Could not OCR this invoice."));
      setLayoutMapper(null);
      return;
    }

    const tables = body.tables ?? body.Tables ?? [];
    const detectedParser = (body.detectedParserName ?? body.DetectedParserName ?? "").trim();
    const parserLines = Number(body.parserLineCount ?? body.ParserLineCount ?? 0);

    if (tables.length === 0) {
      // OCR found no grid — fall back to dedicated parser when it matched the text.
      if (detectedParser && Number.isFinite(parserLines) && parserLines > 0) {
        setHint(`${detectedParser} matched after OCR (no table grid). Loading parser lines…`);
        await parseInvoiceWithParser(file);
        return;
      }
      setError(
        "OCR found text but no product table, and no known invoice format matched. Try the original supplier text PDF, or a clearer photo of the line-item grid."
      );
      setLayoutMapper(null);
      return;
    }

    const table = tables[0];
    const cells = (table.cells ?? table.Cells ?? []).map((row) => [...row]);
    if (cells.length === 0) {
      setError("OCR table was empty.");
      return;
    }

    const colCount = Math.max(...cells.map((r) => r.length), table.columnCount ?? table.ColumnCount ?? 0);
    const saved = loadInvoiceColumnMapping(storeId, globalSupplierName);
    const guess = body.suggestedMapping ?? body.SuggestedMapping;
    const fromGuess = rolesFromGuess(colCount, guess);
    const roles =
      saved && saved.roles.length === colCount
        ? saved.roles
        : fromGuess.roles;
    const headerRowIndex =
      saved && saved.roles.length === colCount
        ? saved.headerRowIndex
        : fromGuess.headerRowIndex;

    setLayoutMapper({
      cells,
      headerRowIndex,
      roles,
      fileName: file.name,
    });
    setSuccess("");
    if (detectedParser && Number.isFinite(parserLines) && parserLines > 0) {
      setHint(
        `OCR ready. ${detectedParser} also recognized ~${parserLines} line${parserLines === 1 ? "" : "s"} — confirm columns, then apply.`
      );
    } else {
      setHint("Confirm which columns are Name, Qty, costs, Tax type, and GST amount (optional), then apply.");
    }
    setError("");
  }

  async function parseInvoiceWithParser(file: File) {
    const form = new FormData();
    form.append("file", file);
    const supplier = encodeURIComponent(globalSupplierName.trim());
    const res = await apiFetch(
      `/api/inventory/invoice/parse?storeId=${storeId}${supplier ? `&supplierName=${supplier}` : ""}`,
      { method: "POST", body: form }
    );
    const body = (await res.json().catch(() => ({}))) as InvoiceParseResponse & Record<string, unknown>;
    if (!res.ok) {
      setError(formatApiError(body, "Could not read invoice with parser after OCR."));
      return;
    }
    await applyParsedInvoice(body);
  }

  async function applyLayoutMapping() {
    if (!storeId || !layoutMapper) return;
    const { nameCol, qtyCol, unitCostCol, lineTotalCol, taxCol, taxAmountCol, expiryCol } = mappingIndexes(layoutMapper.roles);
    if (nameCol < 0 || qtyCol < 0) {
      setError("Map both Name and Qty columns.");
      return;
    }
    if (unitCostCol == null && lineTotalCol == null) {
      setError("Map at least Unit cost or Line total.");
      return;
    }

    setInvoiceLoading(true);
    setError("");
    try {
      const res = await apiFetch(`/api/inventory/invoice/layout-apply?storeId=${storeId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cells: layoutMapper.cells,
          headerRowIndex: layoutMapper.headerRowIndex,
          nameCol,
          qtyCol,
          unitCostCol,
          lineTotalCol,
          taxCol,
          taxAmountCol,
          expiryCol,
          supplierName: globalSupplierName.trim() || null,
        }),
      });
      const body = (await res.json().catch(() => ({}))) as InvoiceParseResponse & Record<string, unknown>;
      if (!res.ok) {
        setError(formatApiError(body, "Could not apply column mapping."));
        return;
      }

      saveInvoiceColumnMapping(storeId, globalSupplierName, {
        headerRowIndex: layoutMapper.headerRowIndex,
        roles: layoutMapper.roles,
      });
      setLayoutMapper(null);
      await applyParsedInvoice(body);
    } catch {
      setError("Could not apply column mapping.");
    } finally {
      setInvoiceLoading(false);
    }
  }

  async function uploadInvoice(file: File) {
    if (!storeId) return;
    const lower = file.name.toLowerCase();
    const isPdf = lower.endsWith(".pdf") || file.type === "application/pdf";
    if (!isPdf && !isImageInvoice(file)) {
      setError("Please upload a PDF or image invoice (JPG, PNG, WEBP).");
      return;
    }

    setInvoiceLoading(true);
    setError("");
    setSuccess("");
    setHint("OCR first…");
    setLayoutMapper(null);
    try {
      // Always OCR → (optional parser hint) → column mapping. Parser-only path only if OCR has no table.
      await extractInvoiceLayout(file);
    } catch {
      setError("Could not upload or read the invoice.");
    } finally {
      setInvoiceLoading(false);
      if (invoiceFileRef.current) invoiceFileRef.current.value = "";
    }
  }

  function appendCatalogRow(product: ProductFields, scannedBarcode: string) {
    const fromInvoice = invoiceFieldsForProduct(product, scannedBarcode);
    const invoiceHint = fromInvoice?._invoiceHint;
    const { _invoiceHint: _, ...invoiceFields } = fromInvoice ?? {};
    const row = createDraftRow("receive", scannedBarcode, {
      name: product.name ?? product.Name ?? "",
      stockCode: product.stockCode ?? product.StockCode ?? "",
      category: product.category ?? product.Category ?? "",
      unitPrice: String(product.unitPrice ?? product.UnitPrice ?? ""),
      catalogProductId: productIdOf(product) || null,
      currentStock: product.stockOnHand ?? product.StockOnHand ?? 0,
      ...invoiceFields,
    });
    appendRow(row);
    if (fromInvoice) {
      setHint(`${invoiceHint ?? `Added "${row.name}" with invoice qty/cost.`} Scan the next item.`);
    } else {
      setHint(`Added "${row.name}" — enter qty, cost, and expiry in the sheet, then scan the next item.`);
    }
  }

  function appendNewRow(
    scannedBarcode: string,
    productName: string,
    productCategory: string,
    similarBypassed?: boolean
  ) {
    const match =
      invoiceImport &&
      findStagedLineMatchForProduct(invoiceImport, { name: productName, barcode: scannedBarcode });
    const fromInvoice = match?.line && match.line.quantity > 0 ? match.line : null;
    if (fromInvoice) {
      consumeInvoiceLine(fromInvoice);
    }
    const row = createDraftRow("new", scannedBarcode, {
      name: productName,
      category: productCategory,
      similarBypassed,
      ...(fromInvoice
        ? {
            quantityToAdd: String(fromInvoice.quantity),
            unitCostPrice: String(fromInvoice.unitCost),
            taxType: fromInvoice.taxType ?? "GstFree",
            taxAmount: fromInvoice.taxAmount == null ? "" : String(fromInvoice.taxAmount),
            expiryDate: fromInvoice.expiryDate ?? "",
          }
        : {}),
    });
    appendRow(row);
    if (fromInvoice) {
      const invoiceLabel = (fromInvoice.cleanedName || fromInvoice.rawName || "invoice line").trim();
      setHint(
        match?.quality === "exact"
          ? `Added "${row.name}" with invoice “${invoiceLabel}” qty/cost. Fill remaining fields, then scan the next item.`
          : `Added "${row.name}" — closest invoice line “${invoiceLabel}” (qty/cost filled). Fill remaining fields, then scan the next item.`
      );
    } else {
      setHint(`Added "${row.name}" as new product — fill in prices and qty in the sheet.`);
    }
  }

  function appendManualRow(scannedBarcode: string, similarBypassed?: boolean) {
    const row = createDraftRow("manual", scannedBarcode, {
      name: "",
      similarBypassed,
    });
    appendRow(row);
    setHint("New row added — enter name, prices, qty, and expiry in the sheet.");
  }

  function updateRow(id: string, patch: Partial<RestockSheetDraftRow>) {
    setSheetLines((prev) => prev.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  }

  /** Editing Total updates Cost ea. (= total ÷ qty) so export/save stay consistent. */
  function applyLineTotal(id: string, totalRaw: string) {
    const row = sheetLines.find((r) => r.id === id);
    if (!row) return;
    const qty = Number(row.quantityToAdd);
    const trimmed = totalRaw.trim();
    if (!Number.isFinite(qty) || qty <= 0) {
      setHint("Enter quantity first, then edit total — total sets cost as total ÷ qty.");
      return;
    }
    if (trimmed === "") {
      updateRow(id, { unitCostPrice: "" });
      return;
    }
    const total = Number(trimmed);
    if (!Number.isFinite(total) || total < 0) return;
    const unitCost = total / qty;
    const unitCostPrice = Number.isInteger(unitCost)
      ? String(unitCost)
      : unitCost.toFixed(4).replace(/\.?0+$/, "");
    updateRow(id, { unitCostPrice });
  }

  function removeSheetLine(id: string) {
    setSheetLines((prev) => prev.filter((line) => line.id !== id));
    if (totalEdit?.id === id) setTotalEdit(null);
  }

  function openSimilarPrompt(
    scannedLabel: string,
    scannedBarcode: string,
    similar: ProductFields[],
    pendingNew?: { name: string; category: string }
  ) {
    setSimilarPrompt({
      scannedLabel,
      barcode: scannedBarcode,
      similar,
      selectedId: productIdOf(similar[0]),
      pendingNew,
    });
  }

  async function fetchSimilarByName(productName: string) {
    const res = await apiFetch(
      `/api/products/similar?storeId=${encodeURIComponent(storeId)}&name=${encodeURIComponent(productName)}`
    );
    if (!res.ok) return [] as ProductFields[];
    return (await res.json()) as ProductFields[];
  }

  function confirmSameProduct() {
    if (!similarPrompt) return;
    const selected = similarPrompt.similar.find((p) => productIdOf(p) === similarPrompt.selectedId);
    if (!selected) return;
    appendCatalogRow(selected, similarPrompt.barcode);
    setSimilarPrompt(null);
    focusScanInput();
  }

  function createSeparately() {
    if (!similarPrompt) return;
    const { barcode: scannedBarcode, pendingNew } = similarPrompt;
    setSimilarPrompt(null);
    if (pendingNew) {
      appendNewRow(scannedBarcode, pendingNew.name, pendingNew.category, true);
    } else {
      appendManualRow(scannedBarcode, true);
    }
    focusScanInput();
  }

  async function searchProductsByName() {
    const query = nameSearch.trim();
    if (!storeId || !query) return;

    setNameSearchLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ storeId, search: query, page: "1", pageSize: "20" });
      const res = await apiFetch(`/api/products?${params.toString()}`);
      const body = (await res.json().catch(() => ({}))) as { items?: ProductFields[]; Items?: ProductFields[] };
      if (!res.ok) {
        setError(formatApiError(body, "Product search failed."));
        setNameSearchResults([]);
        return;
      }
      setNameSearchResults(dedupeProductsByName(body.items ?? body.Items ?? []));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Product search failed.");
      setNameSearchResults([]);
    } finally {
      setNameSearchLoading(false);
    }
  }

  function selectProductFromNameSearch(product: ProductFields) {
    const code = catalogScanCode(product);
    setNameSearchResults([]);
    setNameSearch("");
    appendCatalogRow(product, code);
    focusScanInput();
  }

  async function lookup(code: string) {
    const trimmed = code.trim();
    if (!storeId || !trimmed) return;

    setLoading(true);
    setError("");
    setSuccess("");
    setHint("");

    try {
      const res = await apiFetch(
        `/api/products/by-barcode?storeId=${encodeURIComponent(storeId)}&code=${encodeURIComponent(trimmed)}`
      );
      const body = (await res.json().catch(() => ({}))) as ScanResponse & { title?: string };

      if (!res.ok) {
        setError(body.title ?? `Lookup failed for EAN ${trimmed}.`);
        focusScanInput();
        return;
      }

      const source = body.source ?? body.Source ?? "not_found";
      const scannedBarcode = body.barcode ?? body.Barcode ?? trimmed;

      if (source === "catalog" || source === "catalog_by_name") {
        const product = body.product ?? body.Product;
        if (!product) {
          setError("Product matched but details were missing.");
          return;
        }
        appendCatalogRow(product, scannedBarcode);
        if (source === "catalog_by_name") {
          setHint(
            (body.message ?? body.Message ?? "Matched by name — stock code filled from catalog.") +
              " Enter qty, cost, and expiry in the sheet."
          );
        }
      } else if (source === "external") {
        const external = body.external ?? body.External;
        if (!external) {
          setError("External match missing details.");
          return;
        }
        const similar = body.similarCatalogProducts ?? body.SimilarCatalogProducts ?? [];
        const externalName = external.name ?? external.Name ?? "Scanned product";
        const externalCategory = external.category ?? external.Category ?? "";
        if (similar.length > 0) {
          openSimilarPrompt(externalName, scannedBarcode, similar, {
            name: externalName,
            category: externalCategory,
          });
        } else {
          appendNewRow(scannedBarcode, externalName, externalCategory);
          setHint(body.message ?? body.Message ?? "");
        }
      } else if (source === "new_product") {
        const similar = await fetchSimilarByName(trimmed);
        if (similar.length > 0) {
          openSimilarPrompt(trimmed, scannedBarcode, similar);
        } else {
          appendManualRow(scannedBarcode);
          setHint(body.message ?? body.Message ?? "Enter product details in the new row.");
        }
      } else {
        setError(body.message ?? body.Message ?? `No product found for "${trimmed}".`);
        focusScanInput();
        return;
      }

      setEan("");
      focusScanInput();
    } finally {
      setLoading(false);
    }
  }

  function exportRestockSheet(includeExpiry: boolean) {
    if (!storeId) return;

    const parsed = parseAllDraftRows(sheetLines, globalSupplierName.trim());
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }

    downloadPosRestockCsv(parsed.lines, includeExpiry, storeId);
    setSheetLines([]);
    removeActiveDraftAfterFinish();
    setError("");
    setSuccess(
      `Exported ${parsed.lines.length} line(s) for Idealpos. Upload the CSV to your POS, then sync WooCommerce from Integrations.`
    );
    focusScanInput();
  }

  async function saveRestockToCatalog() {
    if (!storeId) return;

    const parsed = parseAllDraftRows(sheetLines, globalSupplierName.trim());
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }

    setConfirming(true);
    setError("");
    setSuccess("");

    try {
      const res = await apiFetch("/api/inventory/receive-batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storeId,
          supplierName: globalSupplierName.trim() || null,
          invoiceNumber: globalInvoiceNumber.trim() || null,
          lines: parsed.lines.map((line) => ({
            barcode: line.barcode,
            name: line.name,
            sku: line.sku || null,
            stockCode: line.stockCode || null,
            category: line.category || null,
            unitPrice: line.unitPrice,
            unitCostPrice: line.unitCostPrice,
            taxType: line.taxType,
            quantityToAdd: line.quantityToAdd,
            expiryDate: line.expiryDate,
            productId: line.catalogProductId,
            createIfMissing:
              line.mode === "new" || line.mode === "manual" || !line.catalogProductId,
          })),
        }),
      });

      const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        setError(formatApiError(body, "Could not save restock sheet."));
        return;
      }

      const saved = Number(body.savedLines ?? body.SavedLines ?? parsed.lines.length);
      const pausedUntilRaw = body.wooCommerceSyncPausedUntilUtc ?? body.WooCommerceSyncPausedUntilUtc;
      const pausedUntil =
        typeof pausedUntilRaw === "string" || typeof pausedUntilRaw === "number"
          ? new Date(pausedUntilRaw)
          : null;
      setSheetLines([]);
      removeActiveDraftAfterFinish();
      setHint("");
      const pauseNote =
        pausedUntil && !Number.isNaN(pausedUntil.getTime())
          ? ` WooCommerce sync paused until ${pausedUntil.toLocaleString()} while you update POS.`
          : "";
      setSuccess(`Saved ${saved} product(s) to your catalog.${pauseNote}`);
      onReceived?.(`Restock sheet saved (${saved} lines).`);
      focusScanInput();
    } finally {
      setConfirming(false);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") {
      e.preventDefault();
      void lookup(ean);
    }
  }

  const draftGrandTotal = sheetLines.reduce((sum, row) => sum + (draftRowTotalCost(row) ?? 0), 0);
  const hasDraftTotal = sheetLines.some((row) => draftRowTotalCost(row) !== null);

  return (
    <>
      <div className="card full restock-panel">
        <h3 style={{ marginTop: 0 }}>Restock sheet</h3>
        <p className="muted">
          Build your delivery sheet here, then export CSV for Idealpos. Stock in the catalog updates after POS sync
          unless you enable save-to-catalog in your profile.
        </p>

        <div className="restock-toolbar">
          <div className="restock-toolbar-global">
            <label className="promo-label" style={{ margin: 0 }}>
              Supplier
              <select
                className="input"
                value={globalSupplierName}
                onChange={(e) => handleSupplierChange(e.target.value)}
                disabled={!storeId}
              >
                <option value="">Select supplier (optional)</option>
                {globalSupplierName &&
                !suppliers.some((s) => s.toLowerCase() === globalSupplierName.toLowerCase()) ? (
                  <option value={globalSupplierName}>{globalSupplierName}</option>
                ) : null}
                {suppliers.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <input
              className="input"
              placeholder="Invoice number (optional)"
              value={globalInvoiceNumber}
              onChange={(e) => setGlobalInvoiceNumber(e.target.value)}
            />
          </div>
          <div className="restock-supplier-add">
            <input
              className="input"
              placeholder="Add a new supplier…"
              value={newSupplierName}
              onChange={(e) => setNewSupplierName(e.target.value)}
              disabled={!storeId || savingSupplier}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void saveNewSupplier();
                }
              }}
            />
            <button
              className="btn-secondary"
              type="button"
              disabled={!storeId || savingSupplier || !newSupplierName.trim()}
              onClick={() => void saveNewSupplier()}
            >
              {savingSupplier ? "Saving…" : "Save supplier"}
            </button>
          </div>

          {savedDrafts.length > 0 ? (
            <div className="restock-draft-list">
              <div className="restock-draft-list-label">Saved drafts</div>
              <div className="restock-draft-chips">
                {savedDrafts.map((draft) => (
                  <div
                    key={draft.id}
                    className={`restock-draft-chip${activeDraftId === draft.id ? " active" : ""}`}
                  >
                    <button
                      type="button"
                      className="restock-draft-chip-load"
                      onClick={() => loadSavedDraft(draft.id)}
                      title={`Load ${draft.name}${draft.supplierName ? ` (${draft.supplierName})` : ""}`}
                    >
                      <span className="restock-draft-chip-name">{draft.name}</span>
                      <span className="muted restock-draft-chip-meta">
                        {draft.lineCount} line{draft.lineCount === 1 ? "" : "s"}
                        {draft.invoiceNumber ? ` · Inv ${draft.invoiceNumber}` : ""}
                      </span>
                    </button>
                    <button
                      type="button"
                      className="restock-draft-chip-delete"
                      aria-label={`Delete draft ${draft.name}`}
                      title="Delete draft"
                      onClick={(e) => deleteSavedDraft(draft.id, e)}
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          <div className="restock-invoice-upload">
            <input
              ref={invoiceFileRef}
              type="file"
              accept="application/pdf,.pdf,image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
              hidden
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void uploadInvoice(file);
              }}
            />
            <div className="restock-invoice-modes" role="radiogroup" aria-label="Invoice import mode">
              <label className="restock-invoice-mode">
                <input
                  type="radio"
                  name="invoiceImportMode"
                  checked={invoiceImportMode === "scanMap"}
                  onChange={() => setInvoiceImportMode("scanMap")}
                  disabled={invoiceLoading}
                />
                <span>
                  <strong>Scan &amp; map</strong> (default) — stage qty/cost, fill when you scan each barcode
                </span>
              </label>
              <label className="restock-invoice-mode">
                <input
                  type="radio"
                  name="invoiceImportMode"
                  checked={invoiceImportMode === "loadSheet"}
                  onChange={() => setInvoiceImportMode("loadSheet")}
                  disabled={invoiceLoading}
                />
                <span>
                  <strong>Load full invoice</strong> — put every line on the sheet now (no barcode scan needed)
                </span>
              </label>
            </div>
            <button
              className="btn-secondary"
              type="button"
              disabled={!storeId || invoiceLoading}
              onClick={() => invoiceFileRef.current?.click()}
            >
              {invoiceLoading
                ? "Reading invoice…"
                : invoiceImportMode === "loadSheet"
                  ? "Upload invoice → load sheet"
                  : "Upload invoice (PDF or photo)"}
            </button>
            <span className="muted restock-invoice-hint">
              {invoiceImportMode === "loadSheet"
                ? "Text PDFs parse automatically. Photos/scans use OCR — you map Name/Qty/Cost columns. Changing supplier clears a staged scan-map import."
                : "Text PDFs stage qty/cost for barcode scans (3 hours). Photos/scans open column mapping first."}
            </span>
          </div>

          {layoutMapper ? (
            <div className="restock-invoice-banner" role="region" aria-label="Invoice column mapping">
              <div className="restock-invoice-banner-text" style={{ flex: "1 1 100%" }}>
                <strong>Map invoice columns</strong>
                {" — "}
                {layoutMapper.fileName}. Label each column, set the header row, then apply.
              </div>
              <label className="promo-label" style={{ margin: 0 }}>
                Header row
                <select
                  className="input"
                  value={layoutMapper.headerRowIndex}
                  onChange={(e) =>
                    setLayoutMapper((prev) =>
                      prev ? { ...prev, headerRowIndex: Number(e.target.value) } : prev
                    )
                  }
                >
                  {layoutMapper.cells.map((_, idx) => (
                    <option key={idx} value={idx}>
                      Row {idx + 1}
                    </option>
                  ))}
                </select>
              </label>
              <div className="table-wrap" style={{ flex: "1 1 100%", marginTop: 8 }}>
                <table className="data-table restock-layout-map-table">
                  <thead>
                    <tr>
                      {layoutMapper.roles.map((role, col) => (
                        <th key={col}>
                          <select
                            className="cell-input"
                            value={role}
                            aria-label={`Column ${col + 1} role`}
                            onChange={(e) => {
                              const nextRole = e.target.value as InvoiceColumnRole;
                              setLayoutMapper((prev) => {
                                if (!prev) return prev;
                                const roles = [...prev.roles];
                                // Only one column per role (except ignore).
                                if (nextRole !== "ignore") {
                                  for (let i = 0; i < roles.length; i++) {
                                    if (roles[i] === nextRole) roles[i] = "ignore";
                                  }
                                }
                                roles[col] = nextRole;
                                return { ...prev, roles };
                              });
                            }}
                          >
                            <option value="ignore">Ignore</option>
                            <option value="name">Name</option>
                            <option value="qty">Qty</option>
                            <option value="unitCost">Unit cost</option>
                            <option value="lineTotal">Line total</option>
                            <option value="tax">Tax type</option>
                            <option value="taxAmount">GST amount</option>
                            <option value="expiry">Expiry / BBD</option>
                          </select>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {layoutMapper.cells.slice(0, 6).map((row, rIdx) => (
                      <tr
                        key={rIdx}
                        style={
                          rIdx === layoutMapper.headerRowIndex
                            ? { fontWeight: 600, background: "color-mix(in srgb, var(--accent, #2563eb) 8%, transparent)" }
                            : undefined
                        }
                      >
                        {layoutMapper.roles.map((_, cIdx) => (
                          <td key={cIdx}>{row[cIdx] ?? ""}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="restock-invoice-banner-actions">
                <button
                  type="button"
                  className="btn"
                  disabled={invoiceLoading}
                  onClick={() => void applyLayoutMapping()}
                >
                  {invoiceLoading ? "Applying…" : "Apply column mapping"}
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={invoiceLoading}
                  onClick={() => setLayoutMapper(null)}
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : null}

          {invoiceImport ? (
            <div className="restock-invoice-banner" role="status">
              <div className="restock-invoice-banner-text">
                <strong>Invoice import active</strong>
                {" — "}
                {unusedImportCount(invoiceImport)} of {invoiceImport.lines.length} line
                {invoiceImport.lines.length === 1 ? "" : "s"} left
                {invoiceImport.invoiceNumber ? ` · #${invoiceImport.invoiceNumber}` : ""}
                {invoiceImport.supplierName ? ` · ${invoiceImport.supplierName}` : ""}
                {importRemainingLabel ? ` · expires in ${importRemainingLabel}` : ""}
                . Scan barcodes to fill qty and cost from this file.
              </div>
              <div className="restock-invoice-banner-actions">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    const remaining = invoiceImport.lines.filter((line) => !line.used);
                    loadStagedLinesIntoSheet(remaining, true);
                  }}
                >
                  Load remaining into sheet
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => clearStagedInvoice("Invoice import cleared.")}
                >
                  Clear import
                </button>
              </div>
            </div>
          ) : null}

          <div className="restock-toolbar-scan">
            <input
              ref={inputRef}
              className="input"
              placeholder="Scan or type EAN, SKU, or stock code…"
              value={ean}
              onChange={(e) => setEan(e.target.value)}
              onKeyDown={handleKeyDown}
              inputMode="text"
              autoComplete="off"
              disabled={!storeId || loading}
            />
            <button
              className="btn"
              type="button"
              disabled={!storeId || !ean.trim() || loading}
              onClick={() => void lookup(ean)}
            >
              {loading ? "Looking up…" : "Look up"}
            </button>
          </div>

          <div className="restock-toolbar-search">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void searchProductsByName();
              }}
              style={{ display: "flex", gap: 10, flex: "1 1 280px", minWidth: 0 }}
            >
              <input
                className="input"
                placeholder='Or search by name (e.g. "parle")…'
                value={nameSearch}
                onChange={(e) => setNameSearch(e.target.value)}
                style={{ flex: 1, minWidth: 0 }}
                disabled={!storeId || loading}
              />
              <button className="btn-secondary" type="submit" disabled={!storeId || nameSearchLoading || !nameSearch.trim()}>
                {nameSearchLoading ? "Searching…" : "Search"}
              </button>
            </form>
          </div>
        </div>

        {nameSearchResults.length > 0 ? (
          <div style={{ display: "grid", gap: 8, marginBottom: 12 }}>
            {nameSearchResults.map((p) => {
              const id = productIdOf(p);
              const label = p.name ?? p.Name ?? id;
              const stock = p.stockOnHand ?? p.StockOnHand ?? 0;
              return (
                <button
                  key={id}
                  type="button"
                  className="similar-option"
                  onClick={() => selectProductFromNameSearch(p)}
                >
                  <strong>{label}</strong>
                  <span className="muted">
                    {" "}
                    · {displayRestockCode(p)} · {stock} on hand
                  </span>
                </button>
              );
            })}
          </div>
        ) : null}

        {hint && !error ? <p className="muted" style={{ marginTop: 12 }}>{hint}</p> : null}
        {error ? <p className="error" style={{ marginTop: 12 }}>{error}</p> : null}
        {success ? <p className="success" style={{ marginTop: 12 }}>{success}</p> : null}

        <div className="restock-sheet-wrap">
          {sheetLines.length === 0 ? (
            <p className="restock-sheet-empty">
              No lines yet — scan a barcode or search by name
              {invoiceImport ? " (invoice qty/cost will fill in when names match)" : ""}
              , or upload an invoice PDF to stage costs for scanning.
            </p>
          ) : (
            <table className="restock-sheet-table">
              <thead>
                <tr>
                  <th className="col-idx">#</th>
                  <th className="col-code">Stock code</th>
                  <th className="col-barcode">Barcode</th>
                  <th className="col-name">Name</th>
                  <th className="col-onhand">On hand</th>
                  <th className="col-qty">Qty</th>
                  <th className="col-cost">Cost ea.</th>
                  <th className="col-total">Total</th>
                  <th className="col-sell">Sell</th>
                  <th className="col-tax">Tax</th>
                  <th className="col-gst">GST $</th>
                  <th className="col-expiry">Expiry</th>
                  <th className="col-actions" aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {sheetLines.map((row, index) => {
                  const lineTotal = draftRowTotalCost(row);
                  const qtyNum = Number(row.quantityToAdd);
                  const projected =
                    row.mode === "receive" && Number.isFinite(qtyNum) && qtyNum > 0
                      ? row.currentStock + qtyNum
                      : null;
                  const isBestMatch = row.invoiceNameMatch === "best_match";
                  return (
                    <tr
                      key={row.id}
                      className={isBestMatch ? "restock-row-best-match" : undefined}
                      title={
                        isBestMatch
                          ? `Exact name match not found. Closest catalog match used for invoice “${row.invoiceLineName ?? "line"}”.`
                          : undefined
                      }
                    >
                      <td className="cell-readonly">{index + 1}</td>
                      <td>
                        <input
                          className="cell-input"
                          value={row.stockCode}
                          onChange={(e) => updateRow(row.id, { stockCode: e.target.value })}
                          placeholder={
                            row.mode === "new" || row.mode === "manual" || !row.catalogProductId
                              ? "Enter stock code"
                              : "POS code"
                          }
                          aria-label={`Row ${index + 1} stock code`}
                          title={
                            row.mode === "new" || row.mode === "manual" || !row.catalogProductId
                              ? "Not in catalog — enter the POS stock code for this new product"
                              : undefined
                          }
                        />
                      </td>
                      <td>
                        <input
                          className="cell-input"
                          value={row.barcode}
                          onChange={(e) => {
                            const nextBarcode = e.target.value;
                            const patch: Partial<RestockSheetDraftRow> = { barcode: nextBarcode };
                            if (row.mode === "new" || row.mode === "manual" || !row.catalogProductId) {
                              const prevDefault = defaultSkuFromBarcode(row.barcode);
                              if (!row.sku.trim() || row.sku.trim() === prevDefault) {
                                patch.sku = defaultSkuFromBarcode(nextBarcode);
                              }
                            }
                            updateRow(row.id, patch);
                          }}
                          placeholder={
                            row.mode === "new" || row.mode === "manual" || !row.catalogProductId
                              ? "Enter barcode"
                              : "Barcode"
                          }
                          aria-label={`Row ${index + 1} barcode`}
                          title={
                            row.mode === "new" || row.mode === "manual" || !row.catalogProductId
                              ? "Not in catalog — enter or scan the barcode for this new product"
                              : undefined
                          }
                        />
                      </td>
                      <td>
                        <input
                          className="cell-input"
                          value={row.name}
                          onChange={(e) => updateRow(row.id, { name: e.target.value })}
                          placeholder="Product name"
                          aria-label={`Row ${index + 1} name`}
                        />
                        {isBestMatch ? (
                          <p className="restock-best-match-note">
                            Exact name match not found — using best match
                            {row.invoiceLineName ? ` for “${row.invoiceLineName}”` : ""}.
                          </p>
                        ) : null}
                      </td>
                      <td className="cell-readonly">
                        {row.mode === "receive" ? (
                          <>
                            {row.currentStock}
                            {projected !== null ? ` → ${projected}` : ""}
                          </>
                        ) : (
                          "New"
                        )}
                      </td>
                      <td>
                        <input
                          ref={(el) => {
                            qtyInputRefs.current[row.id] = el;
                          }}
                          className="cell-input cell-num"
                          value={row.quantityToAdd}
                          onChange={(e) => updateRow(row.id, { quantityToAdd: e.target.value })}
                          inputMode="numeric"
                          placeholder="0"
                          aria-label={`Row ${index + 1} quantity`}
                        />
                      </td>
                      <td>
                        <input
                          className="cell-input cell-num"
                          value={row.unitCostPrice}
                          onChange={(e) => updateRow(row.id, { unitCostPrice: e.target.value })}
                          inputMode="decimal"
                          placeholder="0.00"
                          aria-label={`Row ${index + 1} cost`}
                        />
                      </td>
                      <td>
                        <input
                          className="cell-input cell-num"
                          value={
                            totalEdit?.id === row.id
                              ? totalEdit.value
                              : lineTotal !== null
                                ? lineTotal.toFixed(2)
                                : ""
                          }
                          onFocus={() =>
                            setTotalEdit({
                              id: row.id,
                              value: lineTotal !== null ? lineTotal.toFixed(2) : "",
                            })
                          }
                          onChange={(e) => setTotalEdit({ id: row.id, value: e.target.value })}
                          onBlur={(e) => {
                            applyLineTotal(row.id, e.target.value);
                            setTotalEdit(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              (e.target as HTMLInputElement).blur();
                            }
                          }}
                          inputMode="decimal"
                          placeholder="0.00"
                          aria-label={`Row ${index + 1} total cost`}
                          title="Edit total to adjust cost ea. (total ÷ qty)"
                        />
                      </td>
                      <td>
                        <input
                          className="cell-input cell-num"
                          value={row.unitPrice}
                          onChange={(e) => updateRow(row.id, { unitPrice: e.target.value })}
                          inputMode="decimal"
                          placeholder="0.00"
                          aria-label={`Row ${index + 1} sell price`}
                        />
                      </td>
                      <td>
                        <select
                          className="cell-input"
                          value={row.taxType}
                          onChange={(e) => updateRow(row.id, { taxType: e.target.value as RestockTaxType })}
                          aria-label={`Row ${index + 1} tax`}
                        >
                          <option value="Gst">GST</option>
                          <option value="GstFree">GST-free</option>
                        </select>
                      </td>
                      <td>
                        <input
                          className="cell-input cell-num"
                          value={row.taxAmount}
                          onChange={(e) => updateRow(row.id, { taxAmount: e.target.value })}
                          inputMode="decimal"
                          placeholder="—"
                          aria-label={`Row ${index + 1} GST amount`}
                          title="Leave blank when the invoice does not show a GST dollar amount"
                        />
                      </td>
                      <td>
                        <input
                          className="cell-input cell-date"
                          type="date"
                          value={row.expiryDate}
                          onChange={(e) => updateRow(row.id, { expiryDate: e.target.value })}
                          aria-label={`Row ${index + 1} expiry`}
                        />
                      </td>
                      <td className="cell-readonly">
                        <button className="btn-secondary" type="button" onClick={() => removeSheetLine(row.id)}>
                          ✕
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {sheetLines.length > 0 ? (
          <div className="restock-sheet-footer">
            <span className="muted">
              {sheetLines.length} line{sheetLines.length === 1 ? "" : "s"}
              {draftSaved ? (
                <>
                  {" "}
                  · <strong>Draft saved</strong> (kept until export or save to catalog)
                </>
              ) : null}
              {hasDraftTotal ? (
                <>
                  {" "}
                  · Total cost: <strong>{formatAud(draftGrandTotal)}</strong>
                </>
              ) : null}
              {globalSupplierName.trim() ? (
                <>
                  {" "}
                  · Supplier: <strong>{globalSupplierName.trim()}</strong>
                </>
              ) : null}
              {globalInvoiceNumber.trim() ? (
                <>
                  {" "}
                  · Invoice: <strong>{globalInvoiceNumber.trim()}</strong>
                </>
              ) : null}
            </span>
            <button className="btn-secondary" type="button" onClick={saveDraft}>
              {draftSaved ? "Update saved draft" : "Save draft"}
            </button>
            <button className="btn" type="button" onClick={() => exportRestockSheet(true)}>
              Export with expiry dates
            </button>
            <button className="btn-secondary" type="button" onClick={() => exportRestockSheet(false)}>
              Export without expiry dates
            </button>
            {restockSaveEnabled ? (
              <button className="btn-secondary" type="button" disabled={confirming} onClick={() => void saveRestockToCatalog()}>
                {confirming ? "Saving…" : "Save to catalog"}
              </button>
            ) : null}
            <button className="btn-secondary" type="button" onClick={clearSheet}>
              Clear sheet
            </button>
          </div>
        ) : null}
      </div>

      {similarPrompt ? (
        <div className="modal-overlay" role="dialog" aria-modal="true" aria-labelledby="similar-product-title">
          <div className="modal-card">
            <h3 id="similar-product-title">Similar product found</h3>
            <p className="muted" style={{ marginTop: 0 }}>
              You scanned: <strong>{similarPrompt.scannedLabel}</strong>
            </p>
            <p style={{ marginBottom: 4 }}>Is this the same product as one already in your catalog?</p>

            {similarPrompt.similar.map((p) => {
              const id = productIdOf(p);
              const label = p.name ?? p.Name ?? id;
              const itemCode = displayRestockCode(p);
              const stock = p.stockOnHand ?? p.StockOnHand ?? 0;
              const selected = similarPrompt.selectedId === id;
              return (
                <button
                  key={id}
                  type="button"
                  className={`similar-option${selected ? " selected" : ""}`}
                  onClick={() => setSimilarPrompt({ ...similarPrompt, selectedId: id })}
                >
                  <strong>{label}</strong>
                  <span className="muted"> · {itemCode} · {stock} on hand</span>
                </button>
              );
            })}

            <div className="modal-actions">
              <button className="btn" type="button" onClick={confirmSameProduct}>
                Yes — same product
              </button>
              <button className="btn-secondary" type="button" onClick={createSeparately}>
                No — create separately
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
