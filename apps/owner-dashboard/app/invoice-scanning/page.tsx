"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { getAccessToken, apiFetch } from "../../lib/api";
import { EanScanPanel } from "../../components/inventory/EanScanPanel";
import { PageHeader } from "../../components/layout/PageHeader";

type StoreRow = { storeId?: string; StoreId?: string; name?: string; Name?: string };

export default function InvoiceScanningPage() {
  const [token, setToken] = useState<string | null>(() => getAccessToken());
  const [stores, setStores] = useState<StoreRow[]>([]);
  const [storeId, setStoreId] = useState("");
  const [result, setResult] = useState("");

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

  if (!token) {
    return (
      <section>
        <PageHeader title="Invoice scanning" subtitle="Sign in as an owner/admin." />
        <Link className="btn" href="/login">
          Go to Login
        </Link>
      </section>
    );
  }

  return (
    <section>
      <PageHeader
        title="Invoice scanning"
        subtitle="Read supplier invoices, scan barcodes, and build your restock sheet."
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
      </div>

      {result ? (
        <div
          className={`panel ${
            result.includes("Received") || result.includes("Added") || result.includes("saved") || result.includes("success")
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

      <EanScanPanel
        storeId={storeId}
        onReceived={(message) => {
          setResult(message);
        }}
      />
    </section>
  );
}
