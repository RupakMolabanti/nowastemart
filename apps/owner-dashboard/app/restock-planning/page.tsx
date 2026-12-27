"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { apiFetch, getAccessToken } from "../../lib/api";
import { RestockPlanningPanel } from "../../components/inventory/RestockPlanningPanel";
import { RequireFullManager } from "../../components/billing/RequireFullManager";
import { PageHeader } from "../../components/layout/PageHeader";

type StoreRow = { storeId?: string; StoreId?: string; name?: string; Name?: string };

export default function RestockPlanningPage() {
  const [token, setToken] = useState<string | null>(() => getAccessToken());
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
        <PageHeader title="Restocking plan" subtitle="Sign in to plan restock orders." />
        <Link className="btn" href="/login">
          Go to Login
        </Link>
      </section>
    );
  }

  return (
    <RequireFullManager feature="Restocking plan">
      <section>
        <PageHeader
          title="Restocking plan"
          subtitle="Build a restock list and compare supplier totals before you buy."
        />

        <div className="toolbar">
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
        </div>

        <RestockPlanningPanel storeId={storeId} />
      </section>
    </RequireFullManager>
  );
}
