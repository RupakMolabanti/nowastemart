"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { apiFetch, getAccessToken } from "../../lib/api";
import { formatAud } from "../../lib/currency";
import { BarChart } from "../../components/BarChart";
import { RequireFullManager } from "../../components/billing/RequireFullManager";

type AnyStore = { storeId?: string; StoreId?: string; name?: string; Name?: string };

type ProductRow = {
  productName?: string;
  ProductName?: string;
  quantitySold?: number;
  QuantitySold?: number;
  revenue?: number;
  Revenue?: number;
};

type CategoryRow = {
  category?: string;
  Category?: string;
  quantitySold?: number;
  QuantitySold?: number;
};

type Trends = {
  totalUnitsSold?: number;
  TotalUnitsSold?: number;
  totalRevenue?: number;
  TotalRevenue?: number;
  topProducts?: ProductRow[];
  TopProducts?: ProductRow[];
  salesByDay?: Array<{ date?: string; Date?: string; quantitySold?: number; QuantitySold?: number }>;
  SalesByDay?: Trends["salesByDay"];
  salesByCategory?: CategoryRow[];
  SalesByCategory?: CategoryRow[];
  salesBySeason?: Record<string, number>;
  SalesBySeason?: Record<string, number>;
};

type OrderSuggestionLine = {
  productLabel?: string;
  ProductLabel?: string;
  sku?: string;
  Sku?: string;
  barcode?: string;
  Barcode?: string;
  unitsSoldInPeriod?: number;
  UnitsSoldInPeriod?: number;
  stockOnHand?: number | null;
  StockOnHand?: number | null;
  suggestedOrderQty?: number;
  SuggestedOrderQty?: number;
  reason?: string;
  Reason?: string;
  suggestedSupplier?: string;
  SuggestedSupplier?: string;
  suggestedUnitCost?: number;
  SuggestedUnitCost?: number;
  supplierReason?: string;
  SupplierReason?: string;
};

type OrderSuggestions = {
  periodDays?: number;
  PeriodDays?: number;
  summary?: string;
  Summary?: string;
  orderNow?: OrderSuggestionLine[];
  OrderNow?: OrderSuggestionLine[];
  skipForNow?: OrderSuggestionLine[];
  SkipForNow?: OrderSuggestionLine[];
};

type Catalog = {
  totalProducts?: number;
  TotalProducts?: number;
  totalStockUnits?: number;
  TotalStockUnits?: number;
  totalRetailValue?: number;
  TotalRetailValue?: number;
  outOfStockProducts?: number;
  OutOfStockProducts?: number;
  needsExpiryCount?: number;
  NeedsExpiryCount?: number;
  expiringWithin7Days?: number;
  ExpiringWithin7Days?: number;
  stockByCategory?: CategoryRow[];
  StockByCategory?: CategoryRow[];
  topProductsByStock?: ProductRow[];
  TopProductsByStock?: ProductRow[];
  expiryBuckets?: Record<string, number>;
  ExpiryBuckets?: Record<string, number>;
};

function num(v: unknown, fallback = 0) {
  return typeof v === "number" ? v : fallback;
}

function pickRecord(data: Trends, camel: keyof Trends, pascal: keyof Trends) {
  return (data[camel] ?? data[pascal]) as unknown;
}

function formatIsoDate(d: Date) {
  return d.toISOString().slice(0, 10);
}

function setRangeDays(days: number) {
  const to = new Date();
  const from = new Date();
  from.setDate(to.getDate() - days + 1);
  return { from: formatIsoDate(from), to: formatIsoDate(to) };
}

function SuggestionTable({
  title,
  rows,
  emptyMessage,
  showOrderQty,
}: {
  title: string;
  rows: OrderSuggestionLine[];
  emptyMessage: string;
  showOrderQty: boolean;
}) {
  if (rows.length === 0) {
    return (
      <div className="card half">
        <h3 style={{ margin: "0 0 8px", fontSize: 16 }}>{title}</h3>
        <p className="muted" style={{ margin: 0, fontSize: 13 }}>{emptyMessage}</p>
      </div>
    );
  }

  return (
    <div className="card half">
      <h3 style={{ margin: "0 0 8px", fontSize: 16 }}>{title}</h3>
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Product</th>
              <th>EAN</th>
              <th>Sold</th>
              <th>Stock</th>
              {showOrderQty ? <th>Order</th> : null}
              <th>Supplier</th>
              <th>Why</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => {
              const stock = row.stockOnHand ?? row.StockOnHand;
              const supplier = row.suggestedSupplier ?? row.SuggestedSupplier;
              const supplierCost = row.suggestedUnitCost ?? row.SuggestedUnitCost;
              const supplierNote = row.supplierReason ?? row.SupplierReason;
              return (
                <tr key={`${row.barcode ?? row.Barcode ?? row.sku ?? row.Sku ?? i}-${i}`}>
                  <td>{row.productLabel ?? row.ProductLabel ?? "—"}</td>
                  <td>{row.barcode ?? row.Barcode ?? row.sku ?? row.Sku ?? "—"}</td>
                  <td>{num(row.unitsSoldInPeriod ?? row.UnitsSoldInPeriod).toLocaleString()}</td>
                  <td>{stock == null ? "—" : stock.toLocaleString()}</td>
                  {showOrderQty ? <td><strong>{num(row.suggestedOrderQty ?? row.SuggestedOrderQty).toLocaleString()}</strong></td> : null}
                  <td style={{ fontSize: 12 }}>
                    {supplier ? (
                      <>
                        <strong>{supplier}</strong>
                        {supplierCost != null ? ` · ${formatAud(supplierCost)} avg` : ""}
                        {supplierNote ? <div className="muted">{supplierNote}</div> : null}
                      </>
                    ) : (
                      <span className="muted">Add supplier when restocking to compare prices.</span>
                    )}
                  </td>
                  <td className="muted" style={{ fontSize: 12 }}>{row.reason ?? row.Reason ?? ""}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function AnalyticsPage() {
  return (
    <RequireFullManager feature="Analytics">
    <Suspense
      fallback={
        <section>
          <h1 className="page-title">Trends & Insights</h1>
          <p className="muted">Loading…</p>
        </section>
      }
    >
      <AnalyticsPageContent />
    </Suspense>
    </RequireFullManager>
  );
}

function AnalyticsPageContent() {
  const searchParams = useSearchParams();
  const focus = searchParams.get("focus");
  const autoLoaded = useRef(false);

  const [token, setToken] = useState<string | null>(null);
  const [storeId, setStoreId] = useState("");
  const [stores, setStores] = useState<AnyStore[]>([]);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [sales, setSales] = useState<Trends | null>(null);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [orderSuggestions, setOrderSuggestions] = useState<OrderSuggestions | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingStores, setLoadingStores] = useState(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadFromDate, setUploadFromDate] = useState("");
  const [uploadToDate, setUploadToDate] = useState("");
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    setToken(getAccessToken());
    const days = focus === "order-suggestions" ? 30 : 90;
    const { from, to } = setRangeDays(days);
    setToDate(to);
    setFromDate(from);
    setUploadToDate(to);
    setUploadFromDate(from);
  }, [focus]);

  useEffect(() => {
    if (!token) return;
    void loadStores();
  }, [token]);

  useEffect(() => {
    if (!token || !storeId || autoLoaded.current) return;
    if (focus !== "order-suggestions" && focus !== "catalog-expiring") return;

    autoLoaded.current = true;
    void (async () => {
      await load();
      window.requestAnimationFrame(() => {
        document.getElementById(focus)?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    })();
  }, [token, storeId, focus]);

  function applyRangePreset(days: number) {
    const { from, to } = setRangeDays(days);
    setFromDate(from);
    setToDate(to);
  }

  async function loadStores() {
    setLoadingStores(true);
    try {
      const res = await apiFetch("/api/stores");
      if (!res.ok) return;
      const json = (await res.json()) as AnyStore[];
      setStores(json);
      const firstId = json?.[0]?.storeId ?? json?.[0]?.StoreId;
      if (firstId) setStoreId(firstId);
    } finally {
      setLoadingStores(false);
    }
  }

  async function load() {
    if (!storeId) return;
    setLoading(true);
    setLoadError(null);
    try {
      const params = new URLSearchParams();
      if (fromDate) params.set("from", new Date(`${fromDate}T00:00:00Z`).toISOString());
      if (toDate) params.set("to", new Date(`${toDate}T23:59:59Z`).toISOString());
      const qs = params.toString();

      const [salesRes, catalogRes, suggestionsRes] = await Promise.all([
        apiFetch(`/api/analytics/stores/${storeId}/trends${qs ? `?${qs}` : ""}`),
        apiFetch(`/api/analytics/stores/${storeId}/catalog-insights`),
        apiFetch(`/api/analytics/stores/${storeId}/order-suggestions${qs ? `?${qs}` : ""}`),
      ]);

      if (!salesRes.ok || !catalogRes.ok || !suggestionsRes.ok) {
        setSales(null);
        setCatalog(null);
        setOrderSuggestions(null);
        const status = !salesRes.ok ? salesRes.status : !catalogRes.ok ? catalogRes.status : suggestionsRes.status;
        setLoadError(status === 401 ? "Session expired — please log in again." : `Could not load insights (${status}).`);
        return;
      }

      setSales((await salesRes.json()) as Trends);
      setCatalog((await catalogRes.json()) as Catalog);
      setOrderSuggestions((await suggestionsRes.json()) as OrderSuggestions);
    } finally {
      setLoading(false);
    }
  }

  async function uploadSalesCsv() {
    if (!storeId || !uploadFile || !uploadFromDate || !uploadToDate) return;
    setUploading(true);
    setUploadStatus(null);
    try {
      const params = new URLSearchParams({
        from: new Date(`${uploadFromDate}T00:00:00Z`).toISOString(),
        to: new Date(`${uploadToDate}T23:59:59Z`).toISOString(),
        replaceExisting: "true",
      });
      const form = new FormData();
      form.append("file", uploadFile);
      const res = await apiFetch(`/api/pos/stores/${storeId}/sales-csv-by-sku?${params}`, {
        method: "POST",
        body: form,
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setUploadStatus(`Upload failed (${res.status}): ${body?.title ?? body?.message ?? "See API logs."}`);
        return;
      }
      const imported = body.importedRows ?? body.ImportedRows ?? 0;
      const failed = body.failedRows ?? body.FailedRows ?? 0;
      const skipped = body.skippedOutOfRange ?? body.SkippedOutOfRange ?? 0;
      const skippedSku = body.importedUnmappedSku ?? body.ImportedUnmappedSku ?? 0;
      const replaced = body.replacedExistingRows ?? body.ReplacedExistingRows ?? 0;
      const warns = (body.warnings ?? body.Warnings ?? []) as string[];
      const errs = (body.errors ?? body.Errors ?? []) as string[];
      setUploadStatus(
        `Imported ${imported} sales (${uploadFromDate} to ${uploadToDate}).` +
          (skipped ? ` ${skipped} rows outside range skipped.` : "") +
          (skippedSku ? ` ${skippedSku} imported by barcode/SKU only (not in catalog yet).` : "") +
          (replaced ? ` Replaced ${replaced} prior upload rows in range.` : "") +
          (failed ? ` ${failed} failed.` : "") +
          (warns[0] ? ` ${warns[0]}` : "") +
          (errs[0] ? ` First error: ${errs[0]}` : "") +
          " Click Load Insights to refresh charts."
      );
      setFromDate(uploadFromDate);
      setToDate(uploadToDate);
    } finally {
      setUploading(false);
    }
  }

  const totalUnits = num(sales?.totalUnitsSold ?? sales?.TotalUnitsSold);
  const totalRevenue = num(sales?.totalRevenue ?? sales?.TotalRevenue);
  const hasSales = sales !== null && (totalUnits > 0 || totalRevenue > 0);
  const hasCatalog = catalog !== null && num(catalog.totalProducts ?? catalog.TotalProducts) > 0;
  const periodDays = num(orderSuggestions?.periodDays ?? orderSuggestions?.PeriodDays);
  const orderNow = (orderSuggestions?.orderNow ?? orderSuggestions?.OrderNow ?? []) as OrderSuggestionLine[];
  const skipForNow = (orderSuggestions?.skipForNow ?? orderSuggestions?.SkipForNow ?? []) as OrderSuggestionLine[];
  const suggestionSummary = orderSuggestions?.summary ?? orderSuggestions?.Summary ?? "";

  const seasonChart = useMemo(() => {
    if (!sales) return [];
    const seasons = (pickRecord(sales, "salesBySeason", "SalesBySeason") as Record<string, number>) ?? {};
    return Object.entries(seasons).map(([label, value]) => ({ label, value }));
  }, [sales]);

  const dayChart = useMemo(() => {
    if (!sales) return [];
    const days = (sales.salesByDay ?? sales.SalesByDay ?? []) as Array<{ date?: string; Date?: string; quantitySold?: number; QuantitySold?: number }>;
    return days.slice(-14).map((d) => ({
      label: (d.date ?? d.Date ?? "").toString(),
      value: num(d.quantitySold ?? d.QuantitySold),
    }));
  }, [sales]);

  const salesCategoryChart = useMemo(() => {
    if (!sales) return [];
    const cats = (sales.salesByCategory ?? sales.SalesByCategory ?? []) as CategoryRow[];
    return cats.map((c) => ({
      label: c.category ?? c.Category ?? "Other",
      value: num(c.quantitySold ?? c.QuantitySold),
    }));
  }, [sales]);

  const topSoldProducts = useMemo(() => {
    if (!sales) return [];
    const rows = sales.topProducts ?? sales.TopProducts ?? [];
    return rows.map((p) => ({
      label: p.productName ?? p.ProductName ?? "Product",
      value: num(p.quantitySold ?? p.QuantitySold),
      sublabel: formatAud(num(p.revenue ?? p.Revenue)),
    }));
  }, [sales]);

  const stockCategoryChart = useMemo(() => {
    if (!catalog) return [];
    const cats = (catalog.stockByCategory ?? catalog.StockByCategory ?? []) as CategoryRow[];
    return cats.map((c) => ({
      label: c.category ?? c.Category ?? "Other",
      value: num(c.quantitySold ?? c.QuantitySold),
    }));
  }, [catalog]);

  const topStockProducts = useMemo(() => {
    if (!catalog) return [];
    const rows = catalog.topProductsByStock ?? catalog.TopProductsByStock ?? [];
    return rows.map((p) => ({
      label: p.productName ?? p.ProductName ?? "Product",
      value: num(p.quantitySold ?? p.QuantitySold),
      sublabel: `${formatAud(num(p.revenue ?? p.Revenue))} value`,
    }));
  }, [catalog]);

  const expiryChart = useMemo(() => {
    if (!catalog) return [];
    const buckets = catalog.expiryBuckets ?? catalog.ExpiryBuckets ?? {};
    return Object.entries(buckets).map(([label, value]) => ({ label, value }));
  }, [catalog]);

  if (!token) {
    return (
      <section>
        <h1 className="page-title">Trends & Insights</h1>
        <p className="page-sub">Please login as an owner/admin to view store trends.</p>
        <Link className="btn" href="/login">Go to Login</Link>
      </section>
    );
  }

  const catalogProducts = num(catalog?.totalProducts ?? catalog?.TotalProducts);
  const catalogUnits = num(catalog?.totalStockUnits ?? catalog?.TotalStockUnits);
  const catalogValue = num(catalog?.totalRetailValue ?? catalog?.TotalRetailValue);
  const expiringSoon = num(catalog?.expiringWithin7Days ?? catalog?.ExpiringWithin7Days);

  return (
    <section>
      <h1 className="page-title">Trends & Insights</h1>
      <p className="page-sub">
        Sales trends and reorder suggestions based on the date range you select.
      </p>

      <div className="grid">
        <div className="card full">
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
            <select
              className="input"
              style={{ maxWidth: 320 }}
              value={storeId}
              onChange={(e) => setStoreId(e.target.value)}
              disabled={loadingStores || stores.length === 0}
            >
              <option value="">{loadingStores ? "Loading stores..." : "Select store"}</option>
              {stores.map((s) => {
                const id = s.storeId ?? s.StoreId ?? "";
                const name = s.name ?? s.Name ?? id;
                return (
                  <option key={id} value={id}>
                    {name}
                  </option>
                );
              })}
            </select>
            <input className="input" type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
            <input className="input" type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
            <button type="button" className="btn-secondary" onClick={() => applyRangePreset(14)}>Last 14 days</button>
            <button type="button" className="btn-secondary" onClick={() => applyRangePreset(30)}>Last 30 days</button>
            <button type="button" className="btn-secondary" onClick={() => applyRangePreset(90)}>Last 90 days</button>
            <button className="btn" onClick={load} disabled={!storeId || loading}>
              {loading ? "Loading..." : "Load Insights"}
            </button>
          </div>
        </div>

        <div className="card full">
          <h3 style={{ margin: "0 0 8px" }}>Upload sales history (CSV)</h3>
          <p className="muted" style={{ margin: "0 0 12px", fontSize: 13 }}>
            CSV columns: <code>Barcode</code> or <code>Sku</code> (barcode preferred), <code>Quantity</code>, <code>UnitPrice</code>, <code>SoldAt</code> (required).
            Optional: <code>ProductName</code> or <code>Name</code> for product labels, and <code>Category</code> for the category chart — both are used when the product is not in your catalog yet.
            Only rows within the date range below are imported.
          </p>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
            <input
              className="input"
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => setUploadFile(e.target.files?.[0] ?? null)}
            />
            <input className="input" type="date" value={uploadFromDate} onChange={(e) => setUploadFromDate(e.target.value)} title="Sales range from" />
            <input className="input" type="date" value={uploadToDate} onChange={(e) => setUploadToDate(e.target.value)} title="Sales range to" />
            <button className="btn" onClick={uploadSalesCsv} disabled={!storeId || !uploadFile || uploading}>
              {uploading ? "Uploading..." : "Upload CSV"}
            </button>
          </div>
          {uploadStatus ? <p className={uploadStatus.includes("failed") ? "error" : "success"} style={{ marginTop: 12, marginBottom: 0 }}>{uploadStatus}</p> : null}
        </div>

        {loadError ? (
          <div className="card full">
            <p className="error">{loadError}</p>
          </div>
        ) : null}

        {catalog || sales || orderSuggestions ? (
          <>
            {hasCatalog ? (
              <>
                <div className="card full">
                  <p className="muted" style={{ margin: 0 }}>
                    <strong>Catalog insights</strong> — from synced WooCommerce stock (no sales data required).
                  </p>
                </div>
                <div className="card kpi">
                  <div className="muted">Products</div>
                  <div className="stat">{catalogProducts.toLocaleString()}</div>
                </div>
                <div className="card kpi">
                  <div className="muted">Units in stock</div>
                  <div className="stat">{catalogUnits.toLocaleString()}</div>
                </div>
                <div className="card kpi">
                  <div className="muted">Retail value</div>
                  <div className="stat">{formatAud(catalogValue)}</div>
                </div>
                <div className="card kpi" id="catalog-expiring">
                  <div className="muted">Expiring ≤ 7 days</div>
                  <div className="stat">{expiringSoon.toLocaleString()}</div>
                  <div className="muted">{num(catalog?.needsExpiryCount ?? catalog?.NeedsExpiryCount)} need expiry set</div>
                </div>
                <div className="card wide">
                  <BarChart title="Stock by category" items={stockCategoryChart} />
                </div>
                <div className="card half">
                  <BarChart title="Expiry buckets (units)" items={expiryChart} />
                </div>
                <div className="card half">
                  <BarChart title="Top stocked products" items={topStockProducts} />
                </div>
              </>
            ) : null}

            {hasSales ? (
              <>
                <div className="card full">
                  <p className="muted" style={{ margin: 0 }}>
                    <strong>Sales trends</strong> — from uploaded CSV, WooCommerce orders, or stock decreases.
                  </p>
                </div>
                <div className="card kpi">
                  <div className="muted">Units sold</div>
                  <div className="stat">{totalUnits.toLocaleString()}</div>
                </div>
                <div className="card kpi">
                  <div className="muted">Revenue</div>
                  <div className="stat">{formatAud(totalRevenue)}</div>
                </div>
                <div className="card kpi">
                  <div className="muted">Period</div>
                  <div className="stat" style={{ fontSize: 22 }}>{periodDays || "—"} days</div>
                  <div className="muted">{fromDate} → {toDate}</div>
                </div>
                <div className="card wide">
                  <BarChart title="Daily sales (last 14 days in range)" items={dayChart} />
                </div>
                <div className="card half">
                  <BarChart title="Seasonal mix" items={seasonChart} />
                </div>
                <div className="card half">
                  <BarChart title="Top selling categories" items={salesCategoryChart} />
                </div>
                <div className="card full">
                  <BarChart title="Top selling products" items={topSoldProducts} />
                </div>
              </>
            ) : catalog ? (
              <div className="card full">
                <p className="muted" style={{ margin: 0 }}>
                  No sales in this date range yet. Upload a CSV or sync WooCommerce orders on Integrations.
                </p>
              </div>
            ) : null}

            {orderSuggestions ? (
              <div id="order-suggestions">
                <div className="card full">
                  <p className="muted" style={{ margin: 0 }}>
                    <strong>Reorder suggestions</strong> — {suggestionSummary}
                    {" "}Order qty = units sold in the period minus current stock. Supplier picks use restock history (optional supplier field — not sent to POS).
                  </p>
                </div>
                <SuggestionTable
                  title="Order now"
                  rows={orderNow}
                  emptyMessage="Nothing to reorder — stock covers demand or no sales in this period."
                  showOrderQty
                />
                <SuggestionTable
                  title="Skip for now"
                  rows={skipForNow}
                  emptyMessage="No products flagged — either everything sold needs reordering or no catalog stock to compare."
                  showOrderQty={false}
                />
              </div>
            ) : null}
          </>
        ) : (
          <div className="card full">
            <p className="muted">Select a store, pick a date range (e.g. Last 14 days), and click Load Insights.</p>
          </div>
        )}
      </div>
    </section>
  );
}
