"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { dedupeProductsByName, displayRestockCode } from "../../lib/inventory/productSearchDisplay";
import { apiFetch, formatApiError } from "../../lib/api";
import { formatAud } from "../../lib/currency";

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
  stockOnHand?: number;
  StockOnHand?: number;
};

type OrderPlanLine = {
  id: string;
  productId: string;
  name: string;
  barcode: string;
  stockCode: string;
  quantity: number;
};

type RestockListSupplierQuote = {
  supplierName?: string;
  SupplierName?: string;
  linesCovered?: number;
  LinesCovered?: number;
  totalLines?: number;
  TotalLines?: number;
  estimatedTotalCost?: number;
  EstimatedTotalCost?: number;
  coversFullList?: boolean;
  CoversFullList?: boolean;
  missingProductLabels?: string[];
  MissingProductLabels?: string[];
};

type RestockListSupplierResponse = {
  recommendedSupplierName?: string | null;
  RecommendedSupplierName?: string | null;
  recommendedTotalCost?: number | null;
  RecommendedTotalCost?: number | null;
  summary?: string;
  Summary?: string;
  quotes?: RestockListSupplierQuote[];
  Quotes?: RestockListSupplierQuote[];
};

type OrderSuggestionLine = {
  productLabel?: string;
  ProductLabel?: string;
  barcode?: string;
  Barcode?: string;
  sku?: string;
  Sku?: string;
  suggestedOrderQty?: number;
  SuggestedOrderQty?: number;
};

type ProductSupplierCompareMatch = {
  productId?: string;
  ProductId?: string;
  name?: string;
  Name?: string;
  sku?: string;
  Sku?: string;
  stockCode?: string;
  StockCode?: string;
  barcode?: string;
  Barcode?: string;
  stockOnHand?: number;
  StockOnHand?: number;
  suggestedSupplier?: string | null;
  SuggestedSupplier?: string | null;
  avgUnitCost?: number | null;
  AvgUnitCost?: number | null;
  supplierReason?: string | null;
  SupplierReason?: string | null;
};

type ProductSupplierCompareResponse = {
  search?: string;
  Search?: string;
  summary?: string;
  Summary?: string;
  cheapestProductId?: string | null;
  CheapestProductId?: string | null;
  cheapestProductName?: string | null;
  CheapestProductName?: string | null;
  cheapestSupplier?: string | null;
  CheapestSupplier?: string | null;
  cheapestAvgUnitCost?: number | null;
  CheapestAvgUnitCost?: number | null;
  matches?: ProductSupplierCompareMatch[];
  Matches?: ProductSupplierCompareMatch[];
};

type RestockPlanningPanelProps = {
  storeId: string;
};

/** Matches OwnerInventoryAlertRules.LowStockThreshold on the API. */
const LOW_STOCK_THRESHOLD = 5;

function productIdOf(p: ProductFields) {
  return p.productId ?? p.ProductId ?? "";
}

function stockOf(p: { stockOnHand?: number; StockOnHand?: number }) {
  return p.stockOnHand ?? p.StockOnHand ?? 0;
}

function isLowStock(p: { stockOnHand?: number; StockOnHand?: number }) {
  return stockOf(p) <= LOW_STOCK_THRESHOLD;
}

function matchToProduct(match: ProductSupplierCompareMatch): ProductFields {
  return {
    productId: match.productId ?? match.ProductId,
    name: match.name ?? match.Name,
    sku: match.sku ?? match.Sku,
    stockCode: match.stockCode ?? match.StockCode,
    barcode: match.barcode ?? match.Barcode,
    stockOnHand: match.stockOnHand ?? match.StockOnHand,
  };
}

export function RestockPlanningPanel({ storeId }: RestockPlanningPanelProps) {
  const scanRef = useRef<HTMLInputElement>(null);
  const [scanCode, setScanCode] = useState("");
  const [search, setSearch] = useState("");
  const [searchResults, setSearchResults] = useState<ProductFields[]>([]);
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [brandCompare, setBrandCompare] = useState<ProductSupplierCompareResponse | null>(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const [scanLoading, setScanLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [qtyDraft, setQtyDraft] = useState("1");
  const [planLines, setPlanLines] = useState<OrderPlanLine[]>([]);
  const [compareLoading, setCompareLoading] = useState(false);
  const [importLoading, setImportLoading] = useState(false);
  const [supplierResult, setSupplierResult] = useState<RestockListSupplierResponse | null>(null);

  const focusScan = useCallback(() => {
    window.setTimeout(() => scanRef.current?.focus(), 0);
  }, []);

  useEffect(() => {
    focusScan();
  }, [storeId, focusScan]);

  useEffect(() => {
    setPlanLines([]);
    setSupplierResult(null);
    setBrandCompare(null);
    setSearchResults([]);
    setError("");
    setSuccess("");
  }, [storeId]);

  function upsertLine(product: ProductFields, quantity: number) {
    const productId = productIdOf(product);
    if (!productId) {
      setError("Product must exist in your catalog.");
      return;
    }

    const name = product.name ?? product.Name ?? "Product";
    const barcode = product.barcode ?? product.Barcode ?? "";
    const stockCode = product.stockCode ?? product.StockCode ?? "";

    setPlanLines((prev) => {
      const existing = prev.find((line) => line.productId === productId);
      if (existing) {
        return prev.map((line) =>
          line.productId === productId ? { ...line, quantity: line.quantity + quantity } : line,
        );
      }
      return [
        ...prev,
        {
          id: crypto.randomUUID(),
          productId,
          name,
          barcode,
          stockCode,
          quantity,
        },
      ];
    });
    setSupplierResult(null);
    setSuccess(`Added ${name} × ${quantity} to your order plan.`);
    setError("");
  }

  async function lookupBarcode() {
    const trimmed = scanCode.trim();
    if (!storeId || !trimmed) return;

    const qty = Number(qtyDraft);
    if (!Number.isFinite(qty) || qty <= 0) {
      setError("Enter a valid order quantity.");
      return;
    }

    setScanLoading(true);
    setError("");
    setSuccess("");

    try {
      const res = await apiFetch(
        `/api/products/by-barcode?storeId=${encodeURIComponent(storeId)}&code=${encodeURIComponent(trimmed)}`,
      );
      const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        setError(formatApiError(body, "Product not found for this barcode."));
        return;
      }

      const product = (body.product ?? body.Product) as ProductFields | undefined;
      const source = String(body.source ?? body.Source ?? "");
      if (!product || source === "not_found") {
        setError(
          (body.message as string) ?? (body.Message as string) ?? "Product not found for this code. Try name search.",
        );
        return;
      }

      upsertLine(product, qty);
      setScanCode("");
      focusScan();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lookup failed.");
    } finally {
      setScanLoading(false);
    }
  }

  async function runSearch(options?: { lowStockOnly?: boolean }) {
    const query = search.trim();
    if (!storeId || !query) return;
    const useLowStock = options?.lowStockOnly ?? lowStockOnly;

    setSearchLoading(true);
    setError("");
    setBrandCompare(null);
    try {
      if (query.length >= 2) {
        const compareRes = await apiFetch(
          `/api/analytics/stores/${storeId}/product-supplier-compare?search=${encodeURIComponent(query)}`,
        );
        const compareBody = (await compareRes.json().catch(() => ({}))) as ProductSupplierCompareResponse &
          Record<string, unknown>;
        if (!compareRes.ok) {
          setError(formatApiError(compareBody, "Search failed."));
          setSearchResults([]);
          return;
        }

        setBrandCompare(compareBody);
        const matches = compareBody.matches ?? compareBody.Matches ?? [];
        const filtered = useLowStock ? matches.filter(isLowStock) : matches;
        setSearchResults(filtered.map(matchToProduct));
        return;
      }

      const params = new URLSearchParams({ storeId, search: query, page: "1", pageSize: "12" });
      const res = await apiFetch(`/api/products?${params.toString()}`);
      const body = (await res.json().catch(() => ({}))) as { items?: ProductFields[]; Items?: ProductFields[] };
      if (!res.ok) {
        setError(formatApiError(body, "Search failed."));
        setSearchResults([]);
        return;
      }
      const items = dedupeProductsByName(body.items ?? body.Items ?? []);
      setSearchResults(useLowStock ? items.filter(isLowStock) : items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Search failed.");
      setSearchResults([]);
      setBrandCompare(null);
    } finally {
      setSearchLoading(false);
    }
  }

  async function importFromReorderSuggestions() {
    if (!storeId) return;

    setImportLoading(true);
    setError("");
    setSuccess("");

    try {
      const res = await apiFetch(`/api/analytics/stores/${storeId}/order-suggestions`);
      const body = (await res.json().catch(() => ({}))) as {
        orderNow?: OrderSuggestionLine[];
        OrderNow?: OrderSuggestionLine[];
      };
      if (!res.ok) {
        setError(formatApiError(body, "Could not load reorder suggestions."));
        return;
      }

      const suggestions = body.orderNow ?? body.OrderNow ?? [];
      if (suggestions.length === 0) {
        setError("No reorder suggestions right now. Upload sales data or widen the analytics date range.");
        return;
      }

      let added = 0;
      let skippedNoCode = 0;
      let skippedNotFound = 0;
      let skippedQty = 0;

      for (const row of suggestions) {
        const qty = row.suggestedOrderQty ?? row.SuggestedOrderQty ?? 0;
        if (qty <= 0) {
          skippedQty += 1;
          continue;
        }

        const barcode = (row.barcode ?? row.Barcode ?? "").trim();
        const sku = (row.sku ?? row.Sku ?? "").trim();
        const codes = [barcode, sku].filter(Boolean);
        if (codes.length === 0) {
          skippedNoCode += 1;
          continue;
        }

        let product: ProductFields | undefined;
        for (const code of codes) {
          const lookupRes = await apiFetch(
            `/api/products/by-barcode?storeId=${encodeURIComponent(storeId)}&code=${encodeURIComponent(code)}`,
          );
          if (!lookupRes.ok) continue;
          const lookupBody = (await lookupRes.json().catch(() => ({}))) as Record<string, unknown>;
          const match = (lookupBody.product ?? lookupBody.Product) as ProductFields | undefined;
          if (match) {
            product = match;
            break;
          }
        }

        if (!product) {
          skippedNotFound += 1;
          continue;
        }

        upsertLine(product, qty);
        added += 1;
      }

      if (added === 0) {
        const parts = [
          skippedNoCode ? `${skippedNoCode} missing code` : null,
          skippedNotFound ? `${skippedNotFound} not in catalog` : null,
          skippedQty ? `${skippedQty} zero qty` : null,
        ].filter(Boolean);
        setError(`Could not import suggestions${parts.length ? ` (${parts.join(", ")})` : "."}`);
        return;
      }

      const skipParts = [
        skippedNoCode ? `${skippedNoCode} no code` : null,
        skippedNotFound ? `${skippedNotFound} not in catalog` : null,
        skippedQty ? `${skippedQty} zero qty` : null,
      ].filter(Boolean);
      setSuccess(
        `Imported ${added} product(s) from reorder suggestions` +
          (skipParts.length ? ` · skipped ${skipParts.join(", ")}` : "") +
          "."
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Import failed.");
    } finally {
      setImportLoading(false);
    }
  }

  async function compareSuppliers() {
    if (!storeId || planLines.length === 0) return;

    setCompareLoading(true);
    setError("");
    setSupplierResult(null);

    try {
      const res = await apiFetch(`/api/analytics/stores/${storeId}/restock-list-supplier`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lines: planLines.map((line) => ({
            productId: line.productId,
            quantity: line.quantity,
          })),
        }),
      });

      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
        setError(formatApiError(body, `Could not compare suppliers (${res.status}).`));
        return;
      }

      setSupplierResult((await res.json()) as RestockListSupplierResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not compare suppliers.");
    } finally {
      setCompareLoading(false);
    }
  }

  function updateQuantity(id: string, value: string) {
    const qty = Number(value);
    if (!Number.isFinite(qty) || qty <= 0) return;
    setPlanLines((prev) => prev.map((line) => (line.id === id ? { ...line, quantity: qty } : line)));
    setSupplierResult(null);
  }

  function removeLine(id: string) {
    setPlanLines((prev) => prev.filter((line) => line.id !== id));
    setSupplierResult(null);
  }

  const recommended =
    supplierResult?.recommendedSupplierName ?? supplierResult?.RecommendedSupplierName ?? null;
  const recommendedCost =
    supplierResult?.recommendedTotalCost ?? supplierResult?.RecommendedTotalCost ?? null;
  const quotes = supplierResult?.quotes ?? supplierResult?.Quotes ?? [];

  return (
    <>
      <div className="panel">
        <h3>Build your order list</h3>
        <p className="muted" style={{ marginTop: 0, fontSize: 13 }}>
          Scan or search products, set quantities, then compare suppliers. When stock arrives, use{" "}
          <Link href="/inventory">Inventory → Receive stock</Link>.
        </p>

        <div className="toolbar" style={{ position: "static", marginBottom: 12 }}>
          <input
            ref={scanRef}
            className="input"
            placeholder="Scan or type EAN or stock code…"
            value={scanCode}
            onChange={(e) => setScanCode(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void lookupBarcode();
              }
            }}
            inputMode="text"
            autoComplete="off"
            disabled={!storeId || scanLoading}
          />
          <input
            className="input"
            style={{ maxWidth: 120 }}
            placeholder="Qty"
            value={qtyDraft}
            onChange={(e) => setQtyDraft(e.target.value)}
            inputMode="numeric"
          />
          <button
            className="btn"
            type="button"
            disabled={!storeId || !scanCode.trim() || scanLoading}
            onClick={() => void lookupBarcode()}
          >
            {scanLoading ? "Looking up…" : "Add"}
          </button>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runSearch();
            }}
            style={{ display: "flex", gap: 8, flexWrap: "wrap", flex: "1 1 220px" }}
          >
            <input
              className="input"
              placeholder="Search by product name…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ flex: "1 1 160px" }}
            />
            <button className="btn-secondary" type="submit" disabled={!storeId || searchLoading}>
              {searchLoading ? "Searching…" : "Search"}
            </button>
            <label
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                whiteSpace: "nowrap",
                fontSize: 13,
                cursor: storeId ? "pointer" : "not-allowed",
                opacity: storeId ? 1 : 0.6,
              }}
            >
              <input
                type="checkbox"
                checked={lowStockOnly}
                disabled={!storeId}
                onChange={(e) => {
                  const next = e.target.checked;
                  setLowStockOnly(next);
                  if (search.trim()) {
                    void runSearch({ lowStockOnly: next });
                  }
                }}
              />
              Low stock only (≤{LOW_STOCK_THRESHOLD})
            </label>
          </form>
        </div>

          {brandCompare ? (
            <div
              style={{
                padding: 12,
                borderRadius: 8,
                border: "1px solid var(--border, #e2e8f0)",
                background: "var(--surface-muted, #f8fafc)",
              }}
            >
              <strong>Brand / supplier compare</strong>
              <p style={{ margin: "6px 0 0" }}>{brandCompare.summary ?? brandCompare.Summary}</p>
              {lowStockOnly ? (
                <p className="muted" style={{ margin: "6px 0 0", fontSize: 13 }}>
                  Showing low-stock matches only (on hand ≤ {LOW_STOCK_THRESHOLD}).
                </p>
              ) : null}
            </div>
          ) : null}

          {brandCompare &&
          (lowStockOnly
            ? (brandCompare.matches ?? brandCompare.Matches ?? []).filter(isLowStock)
            : brandCompare.matches ?? brandCompare.Matches ?? []
          ).length > 0 ? (
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Brand</th>
                    <th>Supplier</th>
                    <th>Avg cost</th>
                    <th>On hand</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {(lowStockOnly
                    ? (brandCompare.matches ?? brandCompare.Matches ?? []).filter(isLowStock)
                    : brandCompare.matches ?? brandCompare.Matches ?? []
                  ).map((match) => {
                    const id = match.productId ?? match.ProductId ?? "";
                    const cheapestId = brandCompare.cheapestProductId ?? brandCompare.CheapestProductId;
                    const isCheapest = Boolean(cheapestId && id === cheapestId);
                    const supplier = match.suggestedSupplier ?? match.SuggestedSupplier;
                    const cost = match.avgUnitCost ?? match.AvgUnitCost;
                    const stock = match.stockOnHand ?? match.StockOnHand ?? 0;
                    const qty = Number(qtyDraft);
                    return (
                      <tr
                        key={id}
                        style={
                          isCheapest
                            ? { background: "color-mix(in srgb, var(--accent, #2563eb) 10%, transparent)" }
                            : undefined
                        }
                      >
                        <td>
                          {isCheapest ? <strong>Cheapest · </strong> : null}
                          {match.name ?? match.Name ?? "—"}
                          <div className="muted" style={{ fontSize: 12 }}>
                            {displayRestockCode(matchToProduct(match))}
                          </div>
                        </td>
                        <td style={{ fontSize: 13 }}>
                          {supplier ? (
                            <>
                              <strong>{supplier}</strong>
                              {(match.supplierReason ?? match.SupplierReason) ? (
                                <div className="muted" style={{ fontSize: 12 }}>
                                  {match.supplierReason ?? match.SupplierReason}
                                </div>
                              ) : null}
                            </>
                          ) : (
                            <span className="muted">No buy history yet</span>
                          )}
                        </td>
                        <td>{cost != null ? formatAud(cost) : "—"}</td>
                        <td>{stock}</td>
                        <td>
                          <button
                            type="button"
                            className="btn-secondary"
                            onClick={() =>
                              upsertLine(matchToProduct(match), Number.isFinite(qty) && qty > 0 ? qty : 1)
                            }
                          >
                            Add
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : searchResults.length > 0 ? (
            <div style={{ display: "grid", gap: 8 }}>
              {searchResults.map((p) => {
                const id = productIdOf(p);
                const label = p.name ?? p.Name ?? id;
                const stock = p.stockOnHand ?? p.StockOnHand ?? 0;
                return (
                  <button
                    key={id}
                    type="button"
                    className="similar-option"
                    onClick={() => {
                      const qty = Number(qtyDraft);
                      upsertLine(p, Number.isFinite(qty) && qty > 0 ? qty : 1);
                    }}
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
          ) : lowStockOnly && search.trim() && !searchLoading && brandCompare ? (
            <p className="muted" style={{ margin: "8px 0 0" }}>
              No low-stock matches for this search (on hand ≤ {LOW_STOCK_THRESHOLD}).
            </p>
          ) : null}

        <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 16 }}>
          <button
            className="btn"
            type="button"
            disabled={!storeId || importLoading}
            onClick={() => void importFromReorderSuggestions()}
          >
            {importLoading ? "Importing…" : "Import from reorder suggestions"}
          </button>
        </div>

        {error ? <p className="error" style={{ marginTop: 12 }}>{error}</p> : null}
        {success ? <p className="success" style={{ marginTop: 12 }}>{success}</p> : null}
      </div>

      {planLines.length > 0 ? (
        <div className="panel">
          <h3>Restocking plan ({planLines.length})</h3>
          <p className="muted" style={{ marginTop: 0, fontSize: 13 }}>
            Compare suppliers for this full list before you place your order.
          </p>

          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Stock code</th>
                  <th>Barcode</th>
                  <th>Product</th>
                  <th>Order qty</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {planLines.map((line) => (
                  <tr key={line.id}>
                    <td>{line.stockCode || "—"}</td>
                    <td>{line.barcode || "—"}</td>
                    <td>{line.name}</td>
                    <td>
                      <input
                        className="input"
                        style={{ maxWidth: 96 }}
                        value={line.quantity}
                        onChange={(e) => updateQuantity(line.id, e.target.value)}
                        inputMode="numeric"
                      />
                    </td>
                    <td>
                      <button className="btn-secondary" type="button" onClick={() => removeLine(line.id)}>
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 16 }}>
            <button
              className="btn"
              type="button"
              disabled={compareLoading}
              onClick={() => void compareSuppliers()}
            >
              {compareLoading ? "Comparing suppliers…" : "Find cheapest supplier for list"}
            </button>
            <button className="btn-secondary" type="button" onClick={() => setPlanLines([])}>
              Clear list
            </button>
          </div>

          {supplierResult ? (
            <div
              style={{
                marginTop: 16,
                padding: 16,
                borderRadius: 8,
                border: "1px solid var(--border, #e2e8f0)",
                background: "var(--surface-muted, #f8fafc)",
              }}
            >
              <h4 style={{ marginTop: 0, marginBottom: 8 }}>Supplier comparison</h4>
              <p style={{ marginTop: 0 }}>{supplierResult.summary ?? supplierResult.Summary}</p>
              {recommended && recommendedCost != null ? (
                <p style={{ marginBottom: 12 }}>
                  <strong>{recommended}</strong> — estimated list total{" "}
                  <strong>{formatAud(recommendedCost)}</strong>
                </p>
              ) : null}
              {quotes.length > 0 ? (
                <div className="data-table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Supplier</th>
                        <th>Lines covered</th>
                        <th>Est. list total</th>
                        <th>Full list?</th>
                        <th>Missing items</th>
                      </tr>
                    </thead>
                    <tbody>
                      {quotes.map((quote) => {
                        const name = quote.supplierName ?? quote.SupplierName ?? "—";
                        const covered = quote.linesCovered ?? quote.LinesCovered ?? 0;
                        const total = quote.totalLines ?? quote.TotalLines ?? 0;
                        const cost = quote.estimatedTotalCost ?? quote.EstimatedTotalCost ?? 0;
                        const full = quote.coversFullList ?? quote.CoversFullList ?? false;
                        const missing = quote.missingProductLabels ?? quote.MissingProductLabels ?? [];
                        return (
                          <tr key={name}>
                            <td>{name}</td>
                            <td>
                              {covered}/{total}
                            </td>
                            <td>{formatAud(cost)}</td>
                            <td>{full ? "Yes" : "No"}</td>
                            <td>{missing.length > 0 ? missing.join(", ") : "—"}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : null}
              <p className="muted" style={{ marginBottom: 0, fontSize: "0.9rem" }}>
                Estimates use past restock costs per supplier. Record supplier names when receiving stock in
                Inventory to improve accuracy.
              </p>
            </div>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
