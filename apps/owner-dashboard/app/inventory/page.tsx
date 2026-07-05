"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { getAccessToken, apiFetch } from "../../lib/api";
import { EanScanPanel } from "../../components/inventory/EanScanPanel";
import { BarcodeCatalogImportPanel } from "../../components/inventory/BarcodeCatalogImportPanel";
import { StockCodeMappingPanel } from "../../components/inventory/StockCodeMappingPanel";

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

export default function InventoryPage() {
  const [token, setToken] = useState<string | null>(null);
  const [stores, setStores] = useState<StoreRow[]>([]);
  const [storeId, setStoreId] = useState("");
  const [pending, setPending] = useState<PendingItem[]>([]);
  const [inventoryId, setInventoryId] = useState("");
  const [discount, setDiscount] = useState("30");
  const [result, setResult] = useState("");
  const [loading, setLoading] = useState(false);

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
        <h1 className="page-title">Inventory Controls</h1>
        <p className="page-sub">You must be logged in as an owner/admin.</p>
        <Link className="btn" href="/login">Go to Login</Link>
      </section>
    );
  }

  return (
    <section>
      <h1 className="page-title">Inventory Controls</h1>
      <p className="page-sub">
        Build a restock sheet and export CSV for Idealpos. Catalog stock updates via POS sync unless save-to-catalog is enabled in your profile.
      </p>

      <div className="grid grid-inventory">
        <div className="card full restock-store-bar">
          <label className="restock-store-label">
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
        </div>

        <EanScanPanel
          storeId={storeId}
          onReceived={(message) => {
            setResult(message);
            refreshPending();
          }}
        />

        <BarcodeCatalogImportPanel
          storeId={storeId}
          onImported={(message) => setResult(message)}
        />
        <StockCodeMappingPanel storeId={storeId} onMapped={(message) => setResult(message)} />

        <div className="card wide" id="pending-expiry">
          <h3 style={{ marginTop: 0 }}>Pending expiry ({pending.length})</h3>
          <p className="muted">Products still waiting for an expiry date after sync.</p>
          {pending.length === 0 ? (
            <p className="success">No products waiting for expiry.</p>
          ) : (
            <div style={{ display: "grid", gap: 8, maxHeight: 280, overflow: "auto" }}>
              {pending.map((p) => {
                const itemCode = p.barcode ?? p.Barcode ?? p.sku ?? p.Sku ?? "";
                const name = p.productName ?? p.ProductName ?? itemCode;
                const qty = p.quantity ?? p.Quantity ?? 0;
                return (
                  <div key={p.inventoryItemId ?? p.InventoryItemId ?? itemCode} className="input" style={{ textAlign: "left" }}>
                    <strong>{itemCode ? `EAN ${itemCode}` : name}</strong> — {name} (qty {qty})
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="card wide">
          <h3 style={{ marginTop: 0 }}>Override Discount</h3>
          <p className="muted">Set a custom discount for a specific inventory item.</p>
          <div style={{ display: "grid", gap: 12 }}>
            <input className="input" placeholder="Inventory Item ID" value={inventoryId} onChange={(e) => setInventoryId(e.target.value)} />
            <input className="input" placeholder="Discount %" value={discount} onChange={(e) => setDiscount(e.target.value)} />
            <button className="btn" disabled={loading || !inventoryId} onClick={overrideDiscount}>
              {loading ? "Submitting..." : "Apply Override"}
            </button>
          </div>
        </div>

        {result ? <div className={`card wide ${result.includes("Received") || result.includes("Added") ? "success" : "error"}`}>{result}</div> : null}
      </div>
    </section>
  );
}
