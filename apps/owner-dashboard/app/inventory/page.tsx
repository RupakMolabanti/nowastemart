"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { getAccessToken, apiFetch } from "../../lib/api";
import { EanScanPanel } from "../../components/inventory/EanScanPanel";
import { BarcodeCatalogImportPanel } from "../../components/inventory/BarcodeCatalogImportPanel";
import { StockCodeMappingPanel } from "../../components/inventory/StockCodeMappingPanel";
import { PageHeader } from "../../components/layout/PageHeader";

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

type InventoryTab = "pending" | "scan" | "import" | "mapping" | "discount";

export default function InventoryPage() {
  const [token, setToken] = useState<string | null>(null);
  const [stores, setStores] = useState<StoreRow[]>([]);
  const [storeId, setStoreId] = useState("");
  const [pending, setPending] = useState<PendingItem[]>([]);
  const [inventoryId, setInventoryId] = useState("");
  const [discount, setDiscount] = useState("30");
  const [result, setResult] = useState("");
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState<InventoryTab>("pending");

  useEffect(() => {
    setToken(getAccessToken());
  }, []);

  useEffect(() => {
    if (!token) return;
    apiFetch("/api/stores").then(async (res) => {
      if (!res.ok) return;
      const json = (await res.json()) as StoreRow[];
      setStores(json);
      const first = json[0]?.storeId ?? json[0]?.StoreId;
      if (first) setStoreId(first);
    });
  }, [token]);

  function refreshPending() {
    if (!token || !storeId) return;
    apiFetch(`/api/inventory/pending-expiry?storeId=${storeId}`).then(async (res) => {
      if (res.ok) setPending((await res.json()) as PendingItem[]);
    });
  }

  useEffect(() => {
    refreshPending();
  }, [token, storeId, result]);

  useEffect(() => {
    if (typeof window === "undefined" || window.location.hash !== "#pending-expiry") return;
    setTab("pending");
    window.requestAnimationFrame(() => {
      document.getElementById("pending-expiry")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }, [pending]);

  async function overrideDiscount() {
    setLoading(true);
    setResult("");
    try {
      const res = await apiFetch("/api/inventory/override-discount", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inventoryItemId: inventoryId, discountPercent: Number(discount) }),
      });
      if (res.status === 401) {
        setResult("Please login first.");
        return;
      }
      setResult(res.ok ? "Discount override submitted successfully." : `Request failed (${res.status})`);
    } finally {
      setLoading(false);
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
        subtitle="Pending expiry, scan receive, imports, and discount overrides."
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
            ["pending", `Pending (${pending.length})`],
            ["scan", "Scan receive"],
            ["import", "Barcode import"],
            ["mapping", "Stock codes"],
            ["discount", "Discount override"],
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
            result.includes("Received") || result.includes("Added") || result.includes("success")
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
          <h2>Pending expiry ({pending.length})</h2>
          <p className="muted" style={{ marginTop: 0 }}>
            Products still waiting for an expiry date after sync.
          </p>
          {pending.length === 0 ? (
            <p className="success">No products waiting for expiry.</p>
          ) : (
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>EAN / SKU</th>
                    <th>Name</th>
                    <th>Qty</th>
                  </tr>
                </thead>
                <tbody>
                  {pending.map((p) => {
                    const itemCode = p.barcode ?? p.Barcode ?? p.sku ?? p.Sku ?? "";
                    const name = p.productName ?? p.ProductName ?? itemCode;
                    const qty = p.quantity ?? p.Quantity ?? 0;
                    return (
                      <tr key={p.inventoryItemId ?? p.InventoryItemId ?? itemCode}>
                        <td>{itemCode || "—"}</td>
                        <td>{name}</td>
                        <td>{qty}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : null}

      {tab === "scan" ? (
        <EanScanPanel
          storeId={storeId}
          onReceived={(message) => {
            setResult(message);
            refreshPending();
          }}
        />
      ) : null}

      {tab === "import" ? (
        <BarcodeCatalogImportPanel storeId={storeId} onImported={(message) => setResult(message)} />
      ) : null}

      {tab === "mapping" ? (
        <StockCodeMappingPanel storeId={storeId} onMapped={(message) => setResult(message)} />
      ) : null}

      {tab === "discount" ? (
        <div className="panel">
          <h2>Override discount</h2>
          <p className="muted" style={{ marginTop: 0 }}>
            Set a custom discount for a specific inventory item.
          </p>
          <div style={{ display: "grid", gap: 10, maxWidth: 420 }}>
            <input
              className="input"
              placeholder="Inventory Item ID"
              value={inventoryId}
              onChange={(e) => setInventoryId(e.target.value)}
            />
            <input
              className="input"
              placeholder="Discount %"
              value={discount}
              onChange={(e) => setDiscount(e.target.value)}
            />
            <button className="btn" disabled={loading || !inventoryId} onClick={() => void overrideDiscount()}>
              {loading ? "Submitting…" : "Apply override"}
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
