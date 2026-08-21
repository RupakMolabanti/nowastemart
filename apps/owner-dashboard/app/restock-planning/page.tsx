"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { apiFetch, getAccessToken } from "../../lib/api";
import { RestockPlanningPanel } from "../../components/inventory/RestockPlanningPanel";
import { RequireFullManager } from "../../components/billing/RequireFullManager";

type StoreRow = { storeId?: string; StoreId?: string; name?: string; Name?: string };

export default function RestockPlanningPage() {
  const [token, setToken] = useState<string | null>(null);
  const [stores, setStores] = useState<StoreRow[]>([]);
  const [storeId, setStoreId] = useState("");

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
        <h1 className="page-title">Order plan</h1>
        <p className="page-sub">You must be logged in as an owner/admin.</p>
        <Link className="btn" href="/login">
          Go to Login
        </Link>
      </section>
    );
  }

  return (
    <RequireFullManager feature="Order plan">
    <section>
      <h1 className="page-title">Order plan</h1>
      <p className="page-sub">
        Plan your next restock order and find which supplier is cheapest for the whole list — before you buy or
        receive stock.
      </p>

      <div className="grid">
        <div className="card wide">
          <h3 style={{ marginTop: 0 }}>Store</h3>
          <select className="input" value={storeId} onChange={(e) => setStoreId(e.target.value)} style={{ maxWidth: 560 }}>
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
        </div>

        <RestockPlanningPanel storeId={storeId} />
      </div>
    </section>
    </RequireFullManager>
  );
}
