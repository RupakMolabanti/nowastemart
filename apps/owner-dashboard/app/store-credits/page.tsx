"use client";

import { useEffect, useState } from "react";
import { apiFetch, getAccessToken } from "../../lib/api";
import { PageHeader } from "../../components/layout/PageHeader";
import { EmptyState } from "../../components/ui/EmptyState";
import { StatusBanner } from "../../components/ui/StatusBanner";

type AnyStore = { storeId?: string; StoreId?: string; name?: string; Name?: string };

type CreditRow = {
  customerId?: string;
  CustomerId?: string;
  customerFullName?: string;
  CustomerFullName?: string;
  customerEmail?: string;
  CustomerEmail?: string;
  customerPhone?: string;
  CustomerPhone?: string;
  balance?: number;
  Balance?: number;
  lastCreditAtUtc?: string;
  LastCreditAtUtc?: string;
};

function pick<T>(obj: Record<string, unknown>, camel: string, pascal: string): T | undefined {
  return (obj[camel] ?? obj[pascal]) as T | undefined;
}

export default function StoreCreditsPage() {
  const [token, setToken] = useState<string | null>(() => getAccessToken());
  const [stores, setStores] = useState<AnyStore[]>([]);
  const [storeId, setStoreId] = useState("");
  const [rows, setRows] = useState<CreditRow[]>([]);
  const [status, setStatus] = useState("");
  const [statusTone, setStatusTone] = useState<"success" | "error" | "info">("info");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setToken(getAccessToken());
  }, []);

  useEffect(() => {
    if (!token) return;
    void loadStores();
  }, [token]);

  useEffect(() => {
    if (!token || !storeId) return;
    void loadCredits();
  }, [token, storeId]);

  async function loadStores() {
    const res = await apiFetch("/api/stores");
    if (!res.ok) return;
    const json = (await res.json()) as AnyStore[];
    setStores(json);
    const first = json[0];
    const id = pick<string>(first as Record<string, unknown>, "storeId", "StoreId") ?? "";
    if (id) setStoreId(id);
  }

  async function loadCredits() {
    setLoading(true);
    setStatus("");
    try {
      const res = await apiFetch(`/api/stores/${storeId}/customer-credits`);
      if (!res.ok) {
        setStatus(`Could not load store credits (${res.status})`);
        setStatusTone("error");
        return;
      }
      setRows((await res.json()) as CreditRow[]);
    } finally {
      setLoading(false);
    }
  }

  const totalOwed = rows.reduce(
    (sum, row) => sum + (pick<number>(row as Record<string, unknown>, "balance", "Balance") ?? 0),
    0
  );

  return (
    <section className="page">
      <PageHeader
        title="Store credits owed"
        subtitle="Customers with wallet balance from cancelled or unavailable orders. This is store credit they can spend here — not a cash payout."
      />

      {status ? <StatusBanner tone={statusTone}>{status}</StatusBanner> : null}

      {stores.length > 1 ? (
        <label className="field" style={{ maxWidth: 360 }}>
          Store
          <select className="input" value={storeId} onChange={(e) => setStoreId(e.target.value)}>
            {stores.map((s) => {
              const id = pick<string>(s as Record<string, unknown>, "storeId", "StoreId") ?? "";
              const name = pick<string>(s as Record<string, unknown>, "name", "Name") ?? "Store";
              return (
                <option key={id} value={id}>
                  {name}
                </option>
              );
            })}
          </select>
        </label>
      ) : null}

      {rows.length > 0 ? (
        <p className="muted" style={{ marginTop: 12 }}>
          Total outstanding store credit: <strong>${totalOwed.toFixed(2)}</strong>
        </p>
      ) : null}

      {loading && rows.length === 0 ? <p className="muted">Loading…</p> : null}

      {!loading && rows.length === 0 ? (
        <EmptyState title="No store credit balances" hint="When you mark an order as cancel / unavailable, the customer credit will appear here." />
      ) : null}

      <div className="ops-list" style={{ marginTop: 16 }}>
        {rows.map((row) => {
          const customerId = pick<string>(row as Record<string, unknown>, "customerId", "CustomerId") ?? "";
          const balance = pick<number>(row as Record<string, unknown>, "balance", "Balance") ?? 0;
          const when = pick<string>(row as Record<string, unknown>, "lastCreditAtUtc", "LastCreditAtUtc");
          return (
            <article key={customerId} className="ops-row">
              <div className="ops-row-main">
                <strong>{pick<string>(row as Record<string, unknown>, "customerFullName", "CustomerFullName")}</strong>
                <div className="muted" style={{ fontSize: 13 }}>
                  {pick<string>(row as Record<string, unknown>, "customerEmail", "CustomerEmail")}{" "}
                  {pick<string>(row as Record<string, unknown>, "customerPhone", "CustomerPhone")}
                </div>
                <div style={{ marginTop: 6, fontSize: 18, fontWeight: 700 }}>
                  Owed: ${balance.toFixed(2)} store credit
                </div>
                {when ? (
                  <div className="muted" style={{ fontSize: 12 }}>
                    Last credit: {new Date(when).toLocaleString()}
                  </div>
                ) : null}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
