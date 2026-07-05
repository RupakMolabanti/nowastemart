"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiFetch, formatApiError } from "../../lib/api";
import { formatAud } from "../../lib/currency";
import {
  downloadPosRestockCsv,
  draftRowTotalCost,
  parseAllDraftRows,
  type RestockSheetDraftRow,
  type RestockSheetLine,
  type RestockTaxType,
} from "../../lib/inventory/restockExport";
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
  const qtyFocusRef = useRef<string | null>(null);
  const qtyInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const [ean, setEan] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [hint, setHint] = useState("");

  const [globalSupplierName, setGlobalSupplierName] = useState("");
  const [globalInvoiceNumber, setGlobalInvoiceNumber] = useState("");
  const [nameSearch, setNameSearch] = useState("");
  const [nameSearchResults, setNameSearchResults] = useState<ProductFields[]>([]);
  const [nameSearchLoading, setNameSearchLoading] = useState(false);
  const [similarPrompt, setSimilarPrompt] = useState<SimilarPrompt | null>(null);
  const [sheetLines, setSheetLines] = useState<RestockSheetDraftRow[]>([]);
  const [exportLines, setExportLines] = useState<RestockSheetLine[]>([]);
  const [confirming, setConfirming] = useState(false);

  const focusScanInput = useCallback(() => {
    window.setTimeout(() => inputRef.current?.focus(), 0);
  }, []);

  useEffect(() => {
    focusScanInput();
  }, [storeId, focusScanInput]);

  useEffect(() => {
    const rowId = qtyFocusRef.current;
    if (!rowId) return;
    qtyFocusRef.current = null;
    window.setTimeout(() => {
      qtyInputRefs.current[rowId]?.focus();
      qtyInputRefs.current[rowId]?.select();
    }, 0);
  }, [sheetLines]);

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
      taxType: fields.taxType ?? "NotApplicable",
      quantityToAdd: fields.quantityToAdd ?? "",
      expiryDate: fields.expiryDate ?? "",
      catalogProductId: fields.catalogProductId ?? null,
      currentStock: fields.currentStock ?? 0,
      similarBypassed: fields.similarBypassed,
    };
  }

  function appendRow(row: RestockSheetDraftRow) {
    setSheetLines((prev) => [...prev, row]);
    qtyFocusRef.current = row.id;
    setError("");
    setSuccess("");
  }

  function appendCatalogRow(product: ProductFields, scannedBarcode: string) {
    const row = createDraftRow("receive", scannedBarcode, {
      name: product.name ?? product.Name ?? "",
      stockCode: product.stockCode ?? product.StockCode ?? "",
      category: product.category ?? product.Category ?? "",
      unitPrice: String(product.unitPrice ?? product.UnitPrice ?? ""),
      catalogProductId: productIdOf(product) || null,
      currentStock: product.stockOnHand ?? product.StockOnHand ?? 0,
    });
    appendRow(row);
    setHint(`Added "${row.name}" — enter qty, cost, and expiry in the sheet, then scan the next item.`);
  }

  function appendNewRow(
    scannedBarcode: string,
    productName: string,
    productCategory: string,
    similarBypassed?: boolean
  ) {
    const row = createDraftRow("new", scannedBarcode, {
      name: productName,
      category: productCategory,
      similarBypassed,
    });
    appendRow(row);
    setHint(`Added "${row.name}" as new product — fill in prices and qty in the sheet.`);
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

  function removeSheetLine(id: string) {
    setSheetLines((prev) => prev.filter((line) => line.id !== id));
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

  async function confirmRestockSheet() {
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
            createIfMissing: line.mode === "new" || line.mode === "manual",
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
      setExportLines(parsed.lines);
      setSheetLines([]);
      const pauseNote =
        pausedUntil && !Number.isNaN(pausedUntil.getTime())
          ? ` WooCommerce sync paused until ${pausedUntil.toLocaleString()} while you update POS.`
          : "";
      setSuccess(`Saved ${saved} product(s) to your catalog.${pauseNote} Export for POS below.`);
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
      <div className="card wide">
        <h3 style={{ marginTop: 0 }}>Restock sheet</h3>
        <p className="muted">
          Scan or search products — each lookup adds a row to the sheet below. Enter qty, cost, and expiry inline,
          then scan the next item. Save when done and export CSV for your POS.
        </p>

        <div style={{ display: "grid", gap: 12, maxWidth: 560, marginBottom: 20 }}>
          <p className="muted" style={{ margin: 0 }}>
            Supplier and invoice apply to the whole delivery.
          </p>
          <input
            className="input"
            placeholder="Supplier / distributor name (optional)"
            value={globalSupplierName}
            onChange={(e) => setGlobalSupplierName(e.target.value)}
          />
          <input
            className="input"
            placeholder="Invoice number (optional)"
            value={globalInvoiceNumber}
            onChange={(e) => setGlobalInvoiceNumber(e.target.value)}
          />
        </div>

        <div style={{ display: "grid", gap: 12, maxWidth: 560 }}>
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

        <div style={{ display: "grid", gap: 12, maxWidth: 560, marginTop: 20 }}>
          <p className="muted" style={{ margin: 0 }}>
            Or search by product name — pick a match to add a row.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void searchProductsByName();
            }}
            style={{ display: "flex", gap: 8, flexWrap: "wrap" }}
          >
            <input
              className="input"
              placeholder='Search name (e.g. "parle")…'
              value={nameSearch}
              onChange={(e) => setNameSearch(e.target.value)}
              style={{ flex: "1 1 200px" }}
              disabled={!storeId || loading}
            />
            <button className="btn-secondary" type="submit" disabled={!storeId || nameSearchLoading || !nameSearch.trim()}>
              {nameSearchLoading ? "Searching…" : "Search"}
            </button>
          </form>
          {nameSearchResults.length > 0 ? (
            <div style={{ display: "grid", gap: 8 }}>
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
        </div>

        {hint && !error ? <p className="muted" style={{ marginTop: 12 }}>{hint}</p> : null}
        {error ? <p className="error" style={{ marginTop: 12 }}>{error}</p> : null}
        {success ? <p className="success" style={{ marginTop: 12 }}>{success}</p> : null}

        <div className="restock-sheet-wrap">
          {sheetLines.length === 0 ? (
            <p className="restock-sheet-empty">No lines yet — scan a barcode or search by name to start.</p>
          ) : (
            <table className="restock-sheet-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Stock code</th>
                  <th>Barcode</th>
                  <th>Name</th>
                  <th>On hand</th>
                  <th>Qty</th>
                  <th>Cost ea.</th>
                  <th>Total</th>
                  <th>Sell</th>
                  <th>Tax</th>
                  <th>Expiry</th>
                  <th />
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
                  return (
                    <tr key={row.id}>
                      <td className="cell-readonly">{index + 1}</td>
                      <td>
                        <input
                          className="cell-input"
                          value={row.stockCode}
                          onChange={(e) => updateRow(row.id, { stockCode: e.target.value })}
                          placeholder="POS code"
                          aria-label={`Row ${index + 1} stock code`}
                        />
                      </td>
                      <td>
                        <input
                          className="cell-input"
                          value={row.barcode}
                          onChange={(e) => updateRow(row.id, { barcode: e.target.value })}
                          placeholder="Barcode"
                          aria-label={`Row ${index + 1} barcode`}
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
                      <td className="cell-readonly">{lineTotal !== null ? formatAud(lineTotal) : "—"}</td>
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
                          <option value="NotApplicable">N/A</option>
                        </select>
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
            <button className="btn" type="button" disabled={confirming} onClick={() => void confirmRestockSheet()}>
              {confirming ? "Saving…" : "Save restock"}
            </button>
            <button className="btn-secondary" type="button" onClick={() => setSheetLines([])}>
              Clear sheet
            </button>
          </div>
        ) : null}
      </div>

      {exportLines.length > 0 ? (
        <div className="card wide">
          <h3 style={{ marginTop: 0 }}>Export for POS</h3>
          <p className="muted" style={{ marginTop: 0 }}>
            Upload one of these files to Idealpos. Then sync WooCommerce from Integrations after POS stock is updated.
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
            <button
              className="btn"
              type="button"
              onClick={() => downloadPosRestockCsv(exportLines, true, storeId)}
            >
              Export with expiry dates
            </button>
            <button
              className="btn-secondary"
              type="button"
              onClick={() => downloadPosRestockCsv(exportLines, false, storeId)}
            >
              Export without expiry dates
            </button>
            <button className="btn-secondary" type="button" onClick={() => setExportLines([])}>
              Dismiss
            </button>
          </div>
        </div>
      ) : null}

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
