"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { getAccessToken, apiFetch } from "../../lib/api";
import { BarcodeCatalogImportPanel } from "../../components/inventory/BarcodeCatalogImportPanel";
import { StockCodeMappingPanel } from "../../components/inventory/StockCodeMappingPanel";
import { PageHeader } from "../../components/layout/PageHeader";
import { SkeletonLines } from "../../components/ui/Skeleton";

type StoreRow = { storeId?: string; StoreId?: string; name?: string; Name?: string };

type PendingItem = {
  inventoryItemId?: string;
  InventoryItemId?: string;
  barcode?: string;
  Barcode?: string;
  sku?: string;
  Sku?: string;
  productName?: string;
  ProductName?: string;
  quantity?: number;
  Quantity?: number;
};

type InventoryTab = "pending" | "import" | "mapping";

const PENDING_PAGE_SIZE = 100;

export default function InventoryPage() {
  const [token, setToken] = useState<string | null>(() => getAccessToken());
  const [stores, setStores] = useState<StoreRow[]>([]);
  const [storeId, setStoreId] = useState("");
  const [pending, setPending] = useState<PendingItem[]>([]);
  const [pendingStoreId, setPendingStoreId] = useState("");
  const [storesError, setStoresError] = useState(false);
  const [result, setResult] = useState("");
  const [tab, setTab] = useState<InventoryTab>("pending");
  const [expiryDrafts, setExpiryDrafts] = useState<Record<string, string>>({});
  const [savingExpiryId, setSavingExpiryId] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(PENDING_PAGE_SIZE);

  useEffect(() => {
    setToken(getAccessToken());
  }, []);

  useEffect(() => {
    if (!token) return;
    apiFetch("/api/stores")
      .then(async (res) => {
        if (!res.ok) {
          setStoresError(true);
          return;
        }
        const json = (await res.json()) as StoreRow[];
        setStores(json);
        const first = json[0]?.storeId ?? json[0]?.StoreId;
        if (first) setStoreId(first);
        else setStoresError(true);
      })
      .catch(() => setStoresError(true));
  }, [token]);

  function refreshPending() {
    if (!token || !storeId) return;
    apiFetch(`/api/inventory/pending-expiry?storeId=${storeId}`)
      .then(async (res) => {
        if (res.ok) setPending((await res.json()) as PendingItem[]);
      })
      .catch(() => undefined)
      .finally(() => setPendingStoreId(storeId));
  }

  const pendingLoaded = !!storeId && pendingStoreId === storeId;

  useEffect(() => {
    refreshPending();
  }, [token, storeId, result]);

  useEffect(() => {
    setVisibleCount(PENDING_PAGE_SIZE);
  }, [storeId]);

  useEffect(() => {
    if (typeof window === "undefined" || window.location.hash !== "#pending-expiry") return;
    setTab("pending");
    window.requestAnimationFrame(() => {
      document.getElementById("pending-expiry")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }, [pending]);

  async function savePendingExpiry(item: PendingItem) {
    if (!storeId) return;
    const rowId = item.inventoryItemId ?? item.InventoryItemId ?? "";
    const barcode = (item.barcode ?? item.Barcode ?? "").trim();
    const sku = (item.sku ?? item.Sku ?? "").trim();
    const expiryDate = (expiryDrafts[rowId] ?? "").trim();
    if (!expiryDate) {
      setResult("Pick an expiry date first.");
      return;
    }
    if (!barcode && !sku) {
      setResult("This row has no barcode or SKU to set expiry.");
      return;
    }

    setSavingExpiryId(rowId);
    setResult("");
    try {
      const endpoint = barcode ? "/api/inventory/set-expiry-by-barcode" : "/api/inventory/set-expiry-by-sku";
      const body = barcode
        ? { storeId, barcode, expiryDate }
        : { storeId, sku, expiryDate };
      const res = await apiFetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        setResult(String(json.message ?? json.title ?? `Could not set expiry (${res.status})`));
        return;
      }
      const name = item.productName ?? item.ProductName ?? (barcode || sku);
      setResult(`Expiry set for ${name}. Set app deals from the Deals tab.`);
      setExpiryDrafts((prev) => {
        const next = { ...prev };
        delete next[rowId];
        return next;
      });
      refreshPending();
    } finally {
      setSavingExpiryId(null);
    }
  }

  if (!token) {
    return (
      <section>
        <PageHeader title="Inventory" subtitle="Sign in as an owner/admin." />
        <Link className="btn" href="/login">
          Go to Login
        </Link>
      </section>
    );
  }

  return (
    <section>
      <PageHeader
        title="Inventory"
        subtitle="Pending expiry, barcode imports, and stock-code mapping. App deals are set under Deals."
      />

      <div className="toolbar">
        <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13 }}>
          Store
          <select className="input" value={storeId} onChange={(e) => setStoreId(e.target.value)}>
            <option value="">Select store</option>
            {stores.map((s) => {
              const id = s.storeId ?? s.StoreId ?? "";
              return (
                <option key={id} value={id}>
                  {s.name ?? s.Name ?? id}
                </option>
              );
            })}
          </select>
        </label>
        {(
          [
            ["pending", pendingLoaded ? `Pending (${pending.length})` : "Pending"],
            ["import", "Barcode import"],
            ["mapping", "Stock codes"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={tab === id ? "btn" : "btn-secondary"}
            style={{ padding: "8px 12px", fontSize: 13 }}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {result ? (
        <div
          className={`panel ${
            result.includes("Received") || result.includes("Added") || result.includes("success") || result.includes("Expiry set")
              ? "success"
              : result.includes("failed") || result.includes("Please")
                ? "error"
                : ""
          }`}
          style={{ marginBottom: 12 }}
        >
          {result}
        </div>
      ) : null}

      {tab === "pending" ? (
        <div className="panel" id="pending-expiry">
          <h2>{pendingLoaded ? `Pending expiry (${pending.length})` : "Pending expiry"}</h2>
          <p className="muted" style={{ marginTop: 0 }}>
            Products still waiting for an expiry date after sync. Setting expiry does not create an app deal —
            use the Deals tab for discount % or selling price.
          </p>
          {storesError ? (
            <p className="error">Could not load your store. Refresh the page to try again.</p>
          ) : !pendingLoaded ? (
            <SkeletonLines lines={5} />
          ) : pending.length === 0 ? (
            <p className="success">No products waiting for expiry.</p>
          ) : (
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>EAN / SKU</th>
                    <th>Name</th>
                    <th>Qty</th>
                    <th>Expiry</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {pending.slice(0, visibleCount).map((p) => {
                    const rowId = p.inventoryItemId ?? p.InventoryItemId ?? "";
                    const itemCode = p.barcode ?? p.Barcode ?? p.sku ?? p.Sku ?? "";
                    const name = p.productName ?? p.ProductName ?? itemCode;
                    const qty = p.quantity ?? p.Quantity ?? 0;
                    const saving = savingExpiryId === rowId;
                    return (
                      <tr key={rowId || itemCode}>
                        <td>{itemCode || "—"}</td>
                        <td>{name}</td>
                        <td>{qty}</td>
                        <td>
                          <input
                            className="input"
                            type="date"
                            aria-label="Expiry date"
                            style={{ maxWidth: 160 }}
                            value={expiryDrafts[rowId] ?? ""}
                            onChange={(e) =>
                              setExpiryDrafts((prev) => ({ ...prev, [rowId]: e.target.value }))
                            }
                            disabled={saving}
                          />
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn"
                            style={{ padding: "6px 10px", fontSize: 12 }}
                            disabled={saving || !expiryDrafts[rowId]}
                            onClick={() => void savePendingExpiry(p)}
                          >
                            {saving ? "Saving…" : "Save"}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {pending.length > visibleCount ? (
                <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 12 }}>
                  <span className="muted">
                    Showing {visibleCount} of {pending.length}
                  </span>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => setVisibleCount((n) => n + PENDING_PAGE_SIZE)}
                  >
                    Show {Math.min(PENDING_PAGE_SIZE, pending.length - visibleCount)} more
                  </button>
                </div>
              ) : null}
            </div>
          )}
        </div>
      ) : null}

      {tab === "import" ? (
        <BarcodeCatalogImportPanel storeId={storeId} onImported={(message) => setResult(message)} />
      ) : null}

      {tab === "mapping" ? (
        <StockCodeMappingPanel storeId={storeId} onMapped={(message) => setResult(message)} />
      ) : null}
    </section>
  );
}
