"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiFetch, formatApiError } from "../../lib/api";
import { formatAud } from "../../lib/currency";
import {
  downloadPosRestockCsv,
  sheetGrandTotalCost,
  sheetLineTotalCost,
  type RestockSheetLine,
  type RestockTaxType,
} from "../../lib/inventory/restockExport";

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

function displayProductCode(p: ProductFields) {
  return p.barcode ?? p.Barcode ?? p.sku ?? p.Sku ?? p.stockCode ?? p.StockCode ?? "—";
}

function scanCodeLabel(code: string) {
  return /^\d{8,}$/.test(code.replace(/\D/g, "")) && code.replace(/\D/g, "").length >= 8
    ? "EAN"
    : "Code";
}

export function EanScanPanel({ storeId, onReceived }: EanScanPanelProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [ean, setEan] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [hint, setHint] = useState("");

  const [mode, setMode] = useState<"idle" | "receive" | "new" | "manual">("idle");
  const [formReady, setFormReady] = useState(false);
  const [barcode, setBarcode] = useState("");
  const [name, setName] = useState("");
  const [sku, setSku] = useState("");
  const [stockCode, setStockCode] = useState("");
  const [category, setCategory] = useState("");
  const [price, setPrice] = useState("");
  const [costPrice, setCostPrice] = useState("");
  const [taxType, setTaxType] = useState<RestockTaxType>("NotApplicable");
  const [currentStock, setCurrentStock] = useState(0);
  const [qtyToAdd, setQtyToAdd] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [globalSupplierName, setGlobalSupplierName] = useState("");
  const [globalInvoiceNumber, setGlobalInvoiceNumber] = useState("");
  const [nameSearch, setNameSearch] = useState("");
  const [nameSearchResults, setNameSearchResults] = useState<ProductFields[]>([]);
  const [nameSearchLoading, setNameSearchLoading] = useState(false);
  const [catalogProductId, setCatalogProductId] = useState<string | null>(null);
  const [similarPrompt, setSimilarPrompt] = useState<SimilarPrompt | null>(null);
  const [similarBypassed, setSimilarBypassed] = useState(false);
  const [sheetLines, setSheetLines] = useState<RestockSheetLine[]>([]);
  const [exportLines, setExportLines] = useState<RestockSheetLine[]>([]);
  const [confirming, setConfirming] = useState(false);

  const focusInput = useCallback(() => {
    window.setTimeout(() => inputRef.current?.focus(), 0);
  }, []);

  useEffect(() => {
    focusInput();
  }, [storeId, focusInput]);

  function resetForm() {
    setMode("idle");
    setFormReady(false);
    setBarcode("");
    setName("");
    setSku("");
    setStockCode("");
    setCategory("");
    setPrice("");
    setCostPrice("");
    setTaxType("NotApplicable");
    setCurrentStock(0);
    setQtyToAdd("");
    setExpiryDate("");
    setError("");
    setHint("");
    setCatalogProductId(null);
    setSimilarPrompt(null);
    setSimilarBypassed(false);
  }

  function openSimilarPrompt(scannedLabel: string, scannedBarcode: string, similar: ProductFields[]) {
    const firstId = productIdOf(similar[0]);
    setSimilarPrompt({
      scannedLabel,
      barcode: scannedBarcode,
      similar,
      selectedId: firstId,
    });
    setFormReady(false);
  }

  function fillFromCatalog(product: ProductFields, scannedBarcode: string) {
    setMode("receive");
    setFormReady(true);
    setBarcode(scannedBarcode);
    setCatalogProductId(productIdOf(product) || null);
    setName(product.name ?? product.Name ?? "");
    setSku(product.sku ?? product.Sku ?? defaultSkuFromBarcode(scannedBarcode));
    setStockCode(product.stockCode ?? product.StockCode ?? "");
    setPrice(String(product.unitPrice ?? product.UnitPrice ?? ""));
    setCurrentStock(product.stockOnHand ?? product.StockOnHand ?? 0);
    setQtyToAdd("");
    setExpiryDate("");
    setCategory(product.category ?? product.Category ?? "");
    setSimilarPrompt(null);
    setSimilarBypassed(false);
  }

  function fillFromNewProduct(
    scannedBarcode: string,
    productName: string,
    productCategory: string,
    deferForm?: boolean
  ) {
    setMode("new");
    setFormReady(!deferForm);
    setBarcode(scannedBarcode);
    setCatalogProductId(null);
    setName(productName);
    setSku(defaultSkuFromBarcode(scannedBarcode));
    setStockCode("");
    setCategory(productCategory);
    setPrice("");
    setCostPrice("");
    setTaxType("NotApplicable");
    setCurrentStock(0);
    setQtyToAdd("");
    setExpiryDate("");
  }

  function fillFromManual(scannedBarcode: string) {
    setMode("manual");
    setFormReady(true);
    setBarcode(scannedBarcode);
    setCatalogProductId(null);
    setName("");
    setSku(defaultSkuFromBarcode(scannedBarcode));
    setStockCode("");
    setCategory("");
    setPrice("");
    setCostPrice("");
    setTaxType("NotApplicable");
    setCurrentStock(0);
    setQtyToAdd("");
    setExpiryDate("");
    setSimilarPrompt(null);
    setSimilarBypassed(false);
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
    fillFromCatalog(selected, similarPrompt.barcode);
    setHint(`Same product — linked to "${selected.name ?? selected.Name}". Edit details below, then receive stock.`);
  }

  function createSeparately() {
    if (!similarPrompt) return;
    const { barcode: scannedBarcode, scannedLabel } = similarPrompt;
    setSimilarBypassed(true);
    setSimilarPrompt(null);
    if (mode === "manual") {
      setFormReady(true);
      setHint("Creating as a separate product.");
      return;
    }
    fillFromNewProduct(scannedBarcode, scannedLabel, category);
    setHint("Creating as a separate product — edit details below.");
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
      setNameSearchResults(body.items ?? body.Items ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Product search failed.");
      setNameSearchResults([]);
    } finally {
      setNameSearchLoading(false);
    }
  }

  function selectProductFromNameSearch(product: ProductFields) {
    const code = displayProductCode(product);
    setNameSearchResults([]);
    setNameSearch("");
    resetForm();
    fillFromCatalog(product, code !== "—" ? code : "");
    setHint("Loaded from catalog — enter quantity and expiry, then add to restock sheet.");
  }

  async function lookup(code: string) {
    const trimmed = code.trim();
    if (!storeId || !trimmed) return;

    setLoading(true);
    setError("");
    setSuccess("");
    resetForm();

    try {
      const res = await apiFetch(
        `/api/products/by-barcode?storeId=${encodeURIComponent(storeId)}&code=${encodeURIComponent(trimmed)}`
      );
      const body = (await res.json().catch(() => ({}))) as ScanResponse & { title?: string };

      if (!res.ok) {
        setError(body.title ?? `Lookup failed for EAN ${trimmed}.`);
        focusInput();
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
        fillFromCatalog(product, scannedBarcode);
        if (source === "catalog_by_name") {
          setHint(body.message ?? body.Message ?? "Matched by name — code filled from your catalog.");
        } else if (body.message ?? body.Message) {
          setHint(body.message ?? body.Message ?? "");
        }
      } else if (source === "external") {
        const external = body.external ?? body.External;
        if (!external) {
          setError("External match missing details.");
          return;
        }
        const similar = body.similarCatalogProducts ?? body.SimilarCatalogProducts ?? [];
        const externalName = external.name ?? external.Name ?? "Scanned product";
        fillFromNewProduct(scannedBarcode, externalName, external.category ?? external.Category ?? "", similar.length > 0);
        if (similar.length > 0) {
          openSimilarPrompt(externalName, scannedBarcode, similar);
        } else {
          setHint(body.message ?? body.Message ?? "");
        }
      } else if (source === "new_product") {
        fillFromManual(scannedBarcode);
        setHint(body.message ?? body.Message ?? "Enter product details — this EAN will be saved for next time.");
      } else {
        setError(body.message ?? body.Message ?? `No product found for "${trimmed}".`);
        focusInput();
        return;
      }

      setEan("");
      focusInput();
    } finally {
      setLoading(false);
    }
  }

  async function addToSheet() {
    if (!storeId || !barcode || mode === "idle") return;

    const unitPrice = Number(price);
    const unitCostPrice = Number(costPrice);
    const addQty = Number(qtyToAdd);

    if (!name.trim()) {
      setError("Product name is required.");
      return;
    }
    if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
      setError("Enter a valid shelf price.");
      return;
    }
    if (!Number.isFinite(unitCostPrice) || unitCostPrice < 0) {
      setError("Enter a valid cost price.");
      return;
    }
    if (!Number.isFinite(addQty) || addQty <= 0) {
      setError("Enter how many units you are adding.");
      return;
    }
    if (!expiryDate) {
      setError("Expiry date is required.");
      return;
    }

    if ((mode === "new" || mode === "manual") && !catalogProductId && !similarBypassed && !similarPrompt) {
      const similar = await fetchSimilarByName(name.trim());
      if (similar.length > 0) {
        openSimilarPrompt(name.trim(), barcode, similar);
        return;
      }
    }

    const line: RestockSheetLine = {
      id: crypto.randomUUID(),
      mode,
      barcode: barcode.trim(),
      stockCode: stockCode.trim(),
      name: name.trim(),
      sku: sku.trim() || defaultSkuFromBarcode(barcode),
      category: category.trim(),
      unitPrice,
      unitCostPrice,
      taxType,
      quantityToAdd: addQty,
      expiryDate,
      catalogProductId,
      supplierName: globalSupplierName.trim(),
    };

    setSheetLines((prev) => [...prev, line]);
    setSuccess(`Added "${line.name}" to restock sheet (${sheetLines.length + 1} line${sheetLines.length === 0 ? "" : "s"}).`);
    setError("");
    resetForm();
    focusInput();
  }

  function removeSheetLine(id: string) {
    setSheetLines((prev) => prev.filter((line) => line.id !== id));
  }

  async function confirmRestockSheet() {
    if (!storeId || sheetLines.length === 0) return;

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
          lines: sheetLines.map((line) => ({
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
        setError(formatApiError(body, "Could not confirm restock sheet."));
        return;
      }

      const saved = Number(body.savedLines ?? body.SavedLines ?? sheetLines.length);
      const pausedUntilRaw = body.wooCommerceSyncPausedUntilUtc ?? body.WooCommerceSyncPausedUntilUtc;
      const pausedUntil =
        typeof pausedUntilRaw === "string" || typeof pausedUntilRaw === "number"
          ? new Date(pausedUntilRaw)
          : null;
      setExportLines([...sheetLines]);
      setSheetLines([]);
      const pauseNote =
        pausedUntil && !Number.isNaN(pausedUntil.getTime())
          ? ` WooCommerce sync paused until ${pausedUntil.toLocaleString()} while you update POS.`
          : "";
      setSuccess(
        `Confirmed ${saved} product(s) in your catalog.${pauseNote} Export for POS below.`
      );
      onReceived?.(`Restock sheet confirmed (${saved} lines).`);
      focusInput();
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

  const addQtyNum = Number(qtyToAdd);
  const costNum = Number(costPrice);
  const totalCostPrice =
    Number.isFinite(addQtyNum) && addQtyNum > 0 && Number.isFinite(costNum) && costNum >= 0
      ? addQtyNum * costNum
      : null;
  const projectedStock =
    mode === "receive" && Number.isFinite(addQtyNum) && addQtyNum > 0
      ? currentStock + addQtyNum
      : null;

  return (
    <>
      <div className="card wide">
        <h3 style={{ marginTop: 0 }}>Scan to receive stock</h3>
        <p className="muted">
          Scan products one at a time and add each line to the restock sheet below. Review the sheet, then
          confirm to save. Export the CSV for your POS — nothing is pushed to WooCommerce from this screen.
        </p>

        <div style={{ display: "grid", gap: 12, maxWidth: 560, marginBottom: 20 }}>
          <p className="muted" style={{ margin: 0 }}>
            Set supplier once for this delivery — applies to every product you add until you change it.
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
            Or search by product name — pick a match to load it for receiving.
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
                      · {displayProductCode(p)} · {stock} on hand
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

        {formReady && mode !== "idle" ? (
          <div style={{ display: "grid", gap: 12, maxWidth: 560, marginTop: 20 }}>
            <p className="muted" style={{ margin: 0 }}>
              {mode === "receive"
                ? `${scanCodeLabel(barcode)} ${barcode} — existing catalog item (${currentStock} on hand now)`
                : mode === "new"
                  ? `EAN ${barcode} — new product (edit before saving)`
                  : `EAN ${barcode} — new to your store (enter details below)`}
            </p>

            <input className="input" placeholder="Scanned code" value={barcode} readOnly />
            <input className="input" placeholder="Product name" value={name} onChange={(e) => setName(e.target.value)} />
            <input className="input" placeholder="Stock code (POS)" value={stockCode} onChange={(e) => setStockCode(e.target.value)} />
            <input className="input" placeholder="SKU / internal code (optional)" value={sku} onChange={(e) => setSku(e.target.value)} />
            <input
              className="input"
              placeholder="Shelf price (AUD)"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              inputMode="decimal"
            />
            <input
              className="input"
              placeholder="Cost price per unit (AUD)"
              value={costPrice}
              onChange={(e) => setCostPrice(e.target.value)}
              inputMode="decimal"
            />
            <select className="input" value={taxType} onChange={(e) => setTaxType(e.target.value as typeof taxType)}>
              <option value="Gst">GST</option>
              <option value="GstFree">GST-free</option>
              <option value="NotApplicable">Not applicable</option>
            </select>

            {mode !== "receive" ? (
              <input
                className="input"
                placeholder="Category (optional)"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              />
            ) : null}

            <input
              className="input"
              placeholder="Quantity to add"
              value={qtyToAdd}
              onChange={(e) => setQtyToAdd(e.target.value)}
              inputMode="numeric"
            />

            {totalCostPrice !== null ? (
              <p className="muted" style={{ margin: 0 }}>
                Total cost: <strong>{formatAud(totalCostPrice)}</strong>
                {Number.isFinite(costNum) ? ` (${formatAud(costNum)} × ${addQtyNum})` : ""}
              </p>
            ) : null}

            {projectedStock !== null ? (
              <p className="muted" style={{ margin: 0 }}>
                After receive: <strong>{projectedStock}</strong> on hand
                {price ? ` · ${formatAud(Number(price) || 0)} each` : ""}
              </p>
            ) : null}

            <input
              className="input"
              type="date"
              value={expiryDate}
              onChange={(e) => setExpiryDate(e.target.value)}
            />

            <button className="btn" type="button" onClick={() => void addToSheet()}>
              Add to restock sheet
            </button>
          </div>
        ) : null}
      </div>

      {sheetLines.length > 0 ? (
        <div className="card wide">
          <h3 style={{ marginTop: 0 }}>Restock sheet ({sheetLines.length})</h3>
          <p className="muted" style={{ marginTop: 0 }}>
            Review lines before confirming. Total cost: <strong>{formatAud(sheetGrandTotalCost(sheetLines))}</strong>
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
          </p>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Stock code</th>
                  <th>Barcode</th>
                  <th>Name</th>
                  <th>SKU</th>
                  <th>Qty</th>
                  <th>Cost ea.</th>
                  <th>Total cost</th>
                  <th>Sell</th>
                  <th>Tax</th>
                  <th>Expiry</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {sheetLines.map((line) => (
                  <tr key={line.id}>
                    <td>{line.stockCode || "—"}</td>
                    <td>{line.barcode}</td>
                    <td>{line.name}</td>
                    <td>{line.sku || "—"}</td>
                    <td>{line.quantityToAdd}</td>
                    <td>{formatAud(line.unitCostPrice)}</td>
                    <td>{formatAud(sheetLineTotalCost(line))}</td>
                    <td>{formatAud(line.unitPrice)}</td>
                    <td>{line.taxType === "Gst" ? "GST" : line.taxType === "GstFree" ? "GST-free" : "N/A"}</td>
                    <td>{line.expiryDate}</td>
                    <td>
                      <button className="btn-secondary" type="button" onClick={() => removeSheetLine(line.id)}>
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 16 }}>
            <button className="btn" type="button" disabled={confirming} onClick={() => void confirmRestockSheet()}>
              {confirming ? "Saving…" : "Confirm restock"}
            </button>
            <button className="btn-secondary" type="button" onClick={() => setSheetLines([])}>
              Clear sheet
            </button>
          </div>
        </div>
      ) : null}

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
              const itemCode = displayProductCode(p);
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
                  <span className="muted"> · EAN {itemCode} · {stock} on hand</span>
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
