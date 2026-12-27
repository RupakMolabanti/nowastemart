"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { PageHeader } from "../../components/layout/PageHeader";
import { EmptyState } from "../../components/ui/EmptyState";
import { SkeletonLines } from "../../components/ui/Skeleton";
import { StatusBanner } from "../../components/ui/StatusBanner";
import { apiFetch, formatApiError, getAccessToken } from "../../lib/api";
import { formatAud } from "../../lib/currency";
import { discountPercentFromPrices } from "../../lib/promotions/discountPercent";

type StoreRow = { storeId?: string; StoreId?: string; name?: string; Name?: string };

type ProductRow = {
  productId?: string;
  ProductId?: string;
  name?: string;
  Name?: string;
  barcode?: string;
  Barcode?: string;
  sku?: string;
  Sku?: string;
  unitPrice?: number;
  UnitPrice?: number;
  imageUrl?: string;
  ImageUrl?: string;
  stockOnHand?: number;
  StockOnHand?: number;
  maxDiscountPercent?: number;
  MaxDiscountPercent?: number;
};

type ProductListResponse = {
  items?: ProductRow[];
  Items?: ProductRow[];
  totalCount?: number;
  TotalCount?: number;
};

type DealMode = "percent" | "price";

const SEP = " | ";

function pid(p: ProductRow) {
  return String(p.productId ?? p.ProductId ?? "");
}

function pname(p: ProductRow) {
  return String(p.name ?? p.Name ?? "Product");
}

function pprice(p: ProductRow) {
  return Number(p.unitPrice ?? p.UnitPrice ?? 0);
}

function pstock(p: ProductRow) {
  return Number(p.stockOnHand ?? p.StockOnHand ?? 0);
}

function pdiscount(p: ProductRow) {
  return Number(p.maxDiscountPercent ?? p.MaxDiscountPercent ?? 0);
}

function productMetaLine(p: ProductRow) {
  const parts = [formatAud(pprice(p))];
  const disc = pdiscount(p);
  if (disc > 0) parts.push(`${disc}% off now`);
  parts.push(`stock ${pstock(p)}`);
  const code = p.barcode ?? p.Barcode;
  if (code) parts.push(String(code));
  return parts.join(SEP);
}

export default function DealsPage() {
  const [token, setToken] = useState<string | null>(() => getAccessToken());
  const [stores, setStores] = useState<StoreRow[]>([]);
  const [storeId, setStoreId] = useState("");
  const [search, setSearch] = useState("");
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [liveDeals, setLiveDeals] = useState<ProductRow[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [loadingLiveDeals, setLoadingLiveDeals] = useState(true);
  const [selectedId, setSelectedId] = useState("");
  const [mode, setMode] = useState<DealMode>("percent");
  const [discountInput, setDiscountInput] = useState("20");
  const [salePriceInput, setSalePriceInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [clearingId, setClearingId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setToken(getAccessToken());
  }, []);

  useEffect(() => {
    if (!token) return;
    const storesFailed = () => {
      setError("Could not load your store. Refresh the page to try again.");
      setLoadingProducts(false);
      setLoadingLiveDeals(false);
    };
    void apiFetch("/api/stores")
      .then(async (res) => {
        if (!res.ok) return storesFailed();
        const body = (await res.json()) as StoreRow[];
        setStores(Array.isArray(body) ? body : []);
        const first = body[0];
        if (first) setStoreId(String(first.storeId ?? first.StoreId ?? ""));
        else storesFailed();
      })
      .catch(storesFailed);
  }, [token]);

  const loadLiveDeals = useCallback(async (sid: string) => {
    if (!sid) {
      setLiveDeals([]);
      return;
    }
    setLoadingLiveDeals(true);
    try {
      const params = new URLSearchParams({
        storeId: sid,
        page: "1",
        pageSize: "100",
        dealsOnly: "true",
        inStockOnly: "false",
      });
      const res = await apiFetch(`/api/products?${params.toString()}`);
      if (!res.ok) {
        setLiveDeals([]);
        return;
      }
      const body = (await res.json()) as ProductListResponse;
      setLiveDeals(body.items ?? body.Items ?? []);
    } catch {
      setLiveDeals([]);
    } finally {
      setLoadingLiveDeals(false);
    }
  }, []);

  const loadProducts = useCallback(async (sid: string, q: string) => {
    if (!sid) {
      setProducts([]);
      return;
    }
    setLoadingProducts(true);
    try {
      const params = new URLSearchParams({
        storeId: sid,
        page: "1",
        pageSize: "40",
        inStockOnly: "false",
      });
      if (q.trim()) params.set("search", q.trim());
      const res = await apiFetch(`/api/products?${params.toString()}`);
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
        setError(formatApiError(body, `Could not load products (${res.status})`));
        setProducts([]);
        return;
      }
      const body = (await res.json()) as ProductListResponse;
      setProducts(body.items ?? body.Items ?? []);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load products.");
      setProducts([]);
    } finally {
      setLoadingProducts(false);
    }
  }, []);

  useEffect(() => {
    if (!storeId) return;
    const t = setTimeout(() => void loadProducts(storeId, search), 250);
    return () => clearTimeout(t);
  }, [storeId, search, loadProducts]);

  useEffect(() => {
    if (!storeId) return;
    void loadLiveDeals(storeId);
  }, [storeId, loadLiveDeals]);

  const selected = useMemo(() => {
    if (!selectedId) return null;
    return (
      products.find((p) => pid(p) === selectedId) ??
      liveDeals.find((p) => pid(p) === selectedId) ??
      null
    );
  }, [products, liveDeals, selectedId]);

  useEffect(() => {
    if (!selected) return;
    const unit = pprice(selected);
    const current = pdiscount(selected);
    if (current > 0) {
      setDiscountInput(String(current));
      const sale = Math.round(unit * (1 - current / 100) * 100) / 100;
      setSalePriceInput(sale.toFixed(2));
    } else {
      setDiscountInput("20");
      const sale = Math.round(unit * 0.8 * 100) / 100;
      setSalePriceInput(sale > 0 ? sale.toFixed(2) : "");
    }
  }, [selectedId]); // eslint-disable-line react-hooks/exhaustive-deps -- seed form when selection changes

  const preview = useMemo(() => {
    if (!selected) return null;
    const unit = pprice(selected);
    if (unit <= 0) return null;
    if (mode === "percent") {
      const pct = Number(discountInput);
      if (!Number.isFinite(pct) || pct < 0 || pct > 95) return null;
      const sale = Math.round(unit * (1 - pct / 100) * 100) / 100;
      return { unit, pct, sale };
    }
    const sale = Number(salePriceInput);
    if (!Number.isFinite(sale) || sale < 0 || sale > unit) return null;
    const pct = discountPercentFromPrices(unit, sale);
    return { unit, pct, sale };
  }, [selected, mode, discountInput, salePriceInput]);

  async function refreshAfterDealChange() {
    await Promise.all([loadProducts(storeId, search), loadLiveDeals(storeId)]);
  }

  async function applyDeal() {
    if (!selected) {
      setError("Select a product first.");
      return;
    }
    if (!preview) {
      setError(mode === "percent" ? "Enter a discount between 0 and 95%." : "Enter a valid selling price.");
      return;
    }
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const body =
        mode === "percent"
          ? { productId: pid(selected), discountPercent: preview.pct }
          : { productId: pid(selected), salePrice: preview.sale };
      const res = await apiFetch("/api/inventory/set-deal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const errBody = (await res.json().catch(() => ({}))) as Record<string, unknown>;
        setError(formatApiError(errBody, `Could not save deal (${res.status})`));
        return;
      }
      const result = (await res.json()) as Record<string, unknown>;
      const name = String(result.productName ?? result.ProductName ?? pname(selected));
      const pct = Number(result.discountPercent ?? result.DiscountPercent ?? preview.pct);
      const sale = Number(result.salePrice ?? result.SalePrice ?? preview.sale);
      setMessage(
        pct > 0
          ? `Deal live for ${name}: ${pct}% off -> ${formatAud(sale)} (shows in customer app Deals).`
          : `Cleared deal on ${name} - back to regular price ${formatAud(pprice(selected))}.`
      );
      await refreshAfterDealChange();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save deal.");
    } finally {
      setSaving(false);
    }
  }

  async function clearDealOnProduct(product: ProductRow) {
    const id = pid(product);
    if (!id) return;
    setClearingId(id);
    setError(null);
    setMessage(null);
    try {
      const res = await apiFetch("/api/inventory/set-deal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId: id, discountPercent: 0 }),
      });
      if (!res.ok) {
        const errBody = (await res.json().catch(() => ({}))) as Record<string, unknown>;
        setError(formatApiError(errBody, `Could not clear deal (${res.status})`));
        return;
      }
      setMessage(`Removed deal on ${pname(product)}.`);
      if (selectedId === id) {
        setDiscountInput("0");
        setSalePriceInput(pprice(product).toFixed(2));
      }
      await refreshAfterDealChange();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not clear deal.");
    } finally {
      setClearingId(null);
    }
  }

  async function clearDeal() {
    if (!selected) return;
    setMode("percent");
    setDiscountInput("0");
    setSalePriceInput(pprice(selected).toFixed(2));
    await clearDealOnProduct(selected);
  }

  if (!token) {
    return (
      <section className="stack">
        <PageHeader title="Deals" subtitle="Sign in to set product deals." />
        <p className="muted">
          <Link href="/login">Sign in</Link> to continue.
        </p>
      </section>
    );
  }

  return (
    <section className="stack">
      <PageHeader
        title="Deals"
        subtitle="Pick a product and set a discount % or selling price. Live deals show here and in the customer app Deals tab."
      />

      {error ? <StatusBanner tone="error">{error}</StatusBanner> : null}
      {message ? <StatusBanner tone="success">{message}</StatusBanner> : null}

      <div className="panel">
        <label style={{ display: "grid", gap: 6, maxWidth: 420 }}>
          <span className="muted">Store</span>
          <select className="input" value={storeId} onChange={(e) => setStoreId(e.target.value)}>
            <option value="">Select store</option>
            {stores.map((s) => {
              const id = String(s.storeId ?? s.StoreId ?? "");
              return (
                <option key={id} value={id}>
                  {s.name ?? s.Name}
                </option>
              );
            })}
          </select>
        </label>
      </div>

      <div className="panel">
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "baseline", flexWrap: "wrap" }}>
          <h2 style={{ marginTop: 0, marginBottom: 0 }}>Live deals</h2>
          <span className="muted" style={{ fontSize: 13 }}>
            {loadingLiveDeals
              ? "Loading..."
              : liveDeals.length === 0
                ? "No published deals yet"
                : `${liveDeals.length} live`}
          </span>
        </div>
        <p className="muted" style={{ marginTop: 6, marginBottom: 12, fontSize: 13 }}>
          Deals published from this page or from Promo posters. Remove any deal when the offer ends.
        </p>
        {loadingLiveDeals && liveDeals.length === 0 ? (
          <SkeletonLines lines={3} />
        ) : !loadingLiveDeals && liveDeals.length === 0 ? (
          <EmptyState title="No live deals" hint="Publish a deal below, or generate a poster and choose Publish as deal." />
        ) : (
          <div style={{ display: "grid", gap: 8, maxHeight: 280, overflow: "auto" }}>
            {liveDeals.map((p) => {
              const id = pid(p);
              const disc = pdiscount(p);
              const unit = pprice(p);
              const sale = Math.round(unit * (1 - disc / 100) * 100) / 100;
              const busy = clearingId === id || saving;
              return (
                <div
                  key={id}
                  style={{
                    display: "flex",
                    gap: 10,
                    alignItems: "center",
                    justifyContent: "space-between",
                    flexWrap: "wrap",
                    padding: "10px 12px",
                    borderRadius: 10,
                    border: "1px solid var(--border, #334155)",
                    background: selectedId === id ? "rgba(15, 118, 110, 0.08)" : "transparent",
                  }}
                >
                  <button
                    type="button"
                    className="deal-pick-row deal-pick-row--plain"
                    onClick={() => setSelectedId(id)}
                    style={{ flex: "1 1 220px" }}
                  >
                    <strong>{pname(p)}</strong>
                    <span className="muted" style={{ fontSize: 12 }}>
                      {disc}% off{SEP}
                      {formatAud(sale)}
                      {SEP}was {formatAud(unit)}
                      {SEP}stock {pstock(p)}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={busy}
                    onClick={() => void clearDealOnProduct(p)}
                  >
                    {busy ? "Removing..." : "Remove deal"}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="deals-workspace-grid">
        <div className="panel">
          <h2 style={{ marginTop: 0 }}>Products</h2>
          <input
            className="input"
            placeholder="Search name, barcode, or SKU"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ marginBottom: 12 }}
          />
          {loadingProducts && products.length === 0 ? (
            <SkeletonLines lines={6} />
          ) : !loadingProducts && products.length === 0 ? (
            <EmptyState title="No products" hint="Try another search, or add products under Catalog." />
          ) : (
            <div style={{ display: "grid", gap: 8, maxHeight: 520, overflow: "auto" }}>
              {products.map((p) => {
                const id = pid(p);
                const active = id === selectedId;
                return (
                  <button
                    key={id}
                    type="button"
                    className="deal-pick-row"
                    onClick={() => setSelectedId(id)}
                    style={{
                      borderColor: active ? "var(--accent, #0f766e)" : undefined,
                      background: active ? "rgba(15, 118, 110, 0.08)" : undefined,
                    }}
                  >
                    <strong>{pname(p)}</strong>
                    <span className="muted" style={{ fontSize: 12 }}>
                      {productMetaLine(p)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="panel">
          <h2 style={{ marginTop: 0 }}>Set deal</h2>
          {!selected ? (
            <p className="muted">Select a product from Live deals or Products.</p>
          ) : (
            <div style={{ display: "grid", gap: 12 }}>
              <div>
                <strong>{pname(selected)}</strong>
                <p className="muted" style={{ margin: "4px 0 0", fontSize: 13 }}>
                  Regular price {formatAud(pprice(selected))}
                  {pdiscount(selected) > 0
                    ? `${SEP}current deal ${pdiscount(selected)}% off`
                    : `${SEP}no deal yet`}
                </p>
              </div>

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button
                  type="button"
                  className={mode === "percent" ? "btn" : "btn-secondary"}
                  onClick={() => setMode("percent")}
                >
                  Discount %
                </button>
                <button
                  type="button"
                  className={mode === "price" ? "btn" : "btn-secondary"}
                  onClick={() => setMode("price")}
                >
                  Selling price
                </button>
              </div>

              {mode === "percent" ? (
                <label style={{ display: "grid", gap: 6 }}>
                  <span className="muted">Discount percent</span>
                  <input
                    className="input"
                    type="number"
                    min={0}
                    max={95}
                    step={1}
                    value={discountInput}
                    onChange={(e) => setDiscountInput(e.target.value)}
                  />
                </label>
              ) : (
                <label style={{ display: "grid", gap: 6 }}>
                  <span className="muted">Selling price (AUD)</span>
                  <input
                    className="input"
                    type="number"
                    min={0}
                    step={0.01}
                    value={salePriceInput}
                    onChange={(e) => setSalePriceInput(e.target.value)}
                  />
                </label>
              )}

              {preview ? (
                <p style={{ margin: 0 }}>
                  Customers will see <strong>{formatAud(preview.sale)}</strong>
                  {preview.pct > 0 ? (
                    <>
                      {" "}
                      (<strong>{preview.pct}% off</strong> was {formatAud(preview.unit)})
                    </>
                  ) : (
                    <> at regular price</>
                  )}
                  .
                </p>
              ) : (
                <p className="muted" style={{ margin: 0 }}>
                  Enter a valid {mode === "percent" ? "discount" : "price"} to preview.
                </p>
              )}

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button className="btn" type="button" disabled={saving || !preview} onClick={() => void applyDeal()}>
                  {saving ? "Saving..." : preview && preview.pct === 0 ? "Clear deal" : "Publish deal"}
                </button>
                {pdiscount(selected) > 0 ? (
                  <button className="btn-secondary" type="button" disabled={saving || clearingId !== null} onClick={() => void clearDeal()}>
                    Remove deal
                  </button>
                ) : null}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}