"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { apiFetch, getAccessToken } from "../../lib/api";
import { RequireFullManager } from "../../components/billing/RequireFullManager";

type AnyStore = { storeId?: string; StoreId?: string; name?: string; Name?: string };

type SlowItem = {
  productId?: string;
  ProductId?: string;
  productName?: string;
  ProductName?: string;
  category?: string;
  Category?: string;
  inventoryItemId?: string;
  InventoryItemId?: string;
  onHandQuantity?: number;
  OnHandQuantity?: number;
  unitsSoldInPeriod?: number;
  UnitsSoldInPeriod?: number;
  daysSinceLastSale?: number | null;
  DaysSinceLastSale?: number | null;
  sellThroughRate?: number;
  SellThroughRate?: number;
};

type NotificationRow = {
  id?: string;
  Id?: string;
  title?: string;
  Title?: string;
  message?: string;
  Message?: string;
  isRead?: boolean;
  IsRead?: boolean;
  createdAtUtc?: string;
  CreatedAtUtc?: string;
};

type PickupVisitRow = {
  visitId?: string;
  VisitId?: string;
  customerFullName?: string;
  CustomerFullName?: string;
  plannedPickupAtUtc?: string;
  PlannedPickupAtUtc?: string;
  items?: { productName?: string; ProductName?: string; quantity?: number; Quantity?: number }[];
  Items?: { productName?: string; ProductName?: string; quantity?: number; Quantity?: number }[];
};

function pick<T>(obj: Record<string, unknown>, camel: string, pascal: string): T | undefined {
  return (obj[camel] ?? obj[pascal]) as T | undefined;
}

export default function AlertsPage() {
  return (
    <RequireFullManager feature="Alerts">
    <Suspense
      fallback={
        <section>
          <h1 className="page-title">Stock Alerts</h1>
          <p className="muted">Loading…</p>
        </section>
      }
    >
      <AlertsPageContent />
    </Suspense>
    </RequireFullManager>
  );
}

function AlertsPageContent() {
  const searchParams = useSearchParams();
  const filter = searchParams.get("filter");
  const focus = searchParams.get("focus");

  const [token, setToken] = useState<string | null>(null);
  const [stores, setStores] = useState<AnyStore[]>([]);
  const [storeId, setStoreId] = useState("");
  const [lookbackDays, setLookbackDays] = useState("14");
  const [slowItems, setSlowItems] = useState<SlowItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationRow[]>([]);
  const [pickupVisits, setPickupVisits] = useState<PickupVisitRow[]>([]);
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setToken(getAccessToken());
  }, []);

  useEffect(() => {
    if (!token) return;
    void loadStores();
    void loadNotifications();
  }, [token]);

  async function loadStores() {
    const res = await apiFetch("/api/stores");
    if (!res.ok) return;
    const json = (await res.json()) as AnyStore[];
    setStores(json);
    const first = json?.[0]?.storeId ?? json?.[0]?.StoreId;
    if (first) setStoreId(first);
  }

  async function loadPickupVisits(id: string) {
    if (!id) {
      setPickupVisits([]);
      return;
    }
    const res = await apiFetch(`/api/pickupvisits?storeId=${id}`);
    if (!res.ok) {
      setPickupVisits([]);
      return;
    }
    setPickupVisits((await res.json()) as PickupVisitRow[]);
  }

  useEffect(() => {
    if (storeId) void loadPickupVisits(storeId);
  }, [storeId]);

  useEffect(() => {
    if (focus === "slow-moving" && storeId) {
      void loadSlowMoving();
    }
    const hash = typeof window !== "undefined" ? window.location.hash : "";
    if (hash) {
      window.requestAnimationFrame(() => {
        document.querySelector(hash)?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }
  }, [focus, storeId]);

  const filteredNotifications = useMemo(() => {
    if (!filter) return notifications;
    return notifications.filter((n) => {
      const title = (n.title ?? n.Title ?? "").toLowerCase();
      if (filter === "low-stock") return title.includes("low stock");
      if (filter === "slow-moving") return title.includes("slow-moving");
      if (filter === "shelf") return title.includes("shelf");
      if (filter === "expiry") return title.includes("expiry");
      return true;
    });
  }, [notifications, filter]);

  const filterLabel =
    filter === "low-stock"
      ? "Low stock"
      : filter === "slow-moving"
        ? "Slow-moving"
        : filter === "shelf"
          ? "Shelf vacancy"
          : filter === "expiry"
            ? "Expiry"
            : null;

  async function loadNotifications() {
    const res = await apiFetch("/api/notifications?limit=50");
    if (!res.ok) return;
    const rows = (await res.json()) as NotificationRow[];
    setNotifications(
      rows.filter((n) => {
        const title = (n.title ?? n.Title ?? "").toLowerCase();
        return (
          title.includes("expiry") ||
          title.includes("low stock") ||
          title.includes("slow-moving") ||
          title.includes("pickup") ||
          title.includes("shelf")
        );
      })
    );
  }

  async function loadSlowMoving() {
    if (!storeId) return;
    setLoading(true);
    setStatus("");
    try {
      const res = await apiFetch(`/api/inventory/slow-moving?storeId=${storeId}&days=${lookbackDays}`);
      if (!res.ok) {
        setStatus(`Failed to load report (${res.status}).`);
        return;
      }
      const body = (await res.json()) as { items?: SlowItem[]; Items?: SlowItem[] };
      setSlowItems(body.items ?? body.Items ?? []);
    } finally {
      setLoading(false);
    }
  }

  async function scheduleDailyJob() {
    setStatus("");
    const res = await apiFetch("/api/inventory/schedule-slow-moving-alerts", { method: "POST" });
    setStatus(res.ok ? "Daily slow-moving alert job scheduled." : `Schedule failed (${res.status}).`);
  }

  async function runAlertsNow() {
    setStatus("");
    const res = await apiFetch(`/api/inventory/run-slow-moving-alerts?days=${lookbackDays}`, { method: "POST" });
    if (!res.ok) {
      setStatus(`Run failed (${res.status}).`);
      return;
    }
    const body = (await res.json()) as { created?: number; Created?: number };
    const created = body.created ?? body.Created ?? 0;
    setStatus(`Created ${created} new alert(s).`);
    await loadNotifications();
  }

  async function runInventoryAlertsNow() {
    setStatus("");
    const res = await apiFetch("/api/inventory/run-owner-inventory-alerts", { method: "POST" });
    if (!res.ok) {
      setStatus(`Inventory alert run failed (${res.status}).`);
      return;
    }
    const body = (await res.json()) as {
      expiryAlertsCreated?: number;
      ExpiryAlertsCreated?: number;
      lowStockAlertsCreated?: number;
      LowStockAlertsCreated?: number;
      shelfVacancyAlertsCreated?: number;
      ShelfVacancyAlertsCreated?: number;
    };
    const expiry = body.expiryAlertsCreated ?? body.ExpiryAlertsCreated ?? 0;
    const low = body.lowStockAlertsCreated ?? body.LowStockAlertsCreated ?? 0;
    const shelf = body.shelfVacancyAlertsCreated ?? body.ShelfVacancyAlertsCreated ?? 0;
    setStatus(`Created ${expiry} expiry, ${low} low-stock, and ${shelf} shelf vacancy alert(s).`);
    await loadNotifications();
  }

  async function markAllRead() {
    const res = await apiFetch("/api/notifications/read-all", { method: "POST" });
    if (res.ok) await loadNotifications();
  }

  if (!token) {
    return (
      <section>
        <h1 className="page-title">Stock Alerts</h1>
        <p className="page-sub">Login to review slow-moving SKUs and alert history.</p>
        <Link className="btn" href="/login">Go to Login</Link>
      </section>
    );
  }

  return (
    <section>
      <h1 className="page-title">Stock Alerts</h1>
      <p className="page-sub">
        Expiry (≤14 days), low stock (≤5 units), slow movers, and shelf vacancy (more than 7 sold today). Alerts run hourly and email the store owner automatically.
      </p>

      <div className="grid">
        <div className="card full">
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
            <select className="input" style={{ maxWidth: 360 }} value={storeId} onChange={(e) => setStoreId(e.target.value)}>
              <option value="">Select store</option>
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
            <input
              className="input"
              style={{ maxWidth: 120 }}
              value={lookbackDays}
              onChange={(e) => setLookbackDays(e.target.value)}
              placeholder="Days"
            />
            <button className="btn" onClick={loadSlowMoving} disabled={!storeId || loading}>
              {loading ? "Loading..." : "Analyze Slow Movers"}
            </button>
            <button className="btn" onClick={runInventoryAlertsNow}>
              Run Expiry / Low Stock
            </button>
            <button className="btn" onClick={runAlertsNow}>
              Run Slow Movers
            </button>
            <button className="btn" onClick={scheduleDailyJob}>
              Schedule Daily Job
            </button>
          </div>
          {status ? <p className={status.includes("Failed") ? "error" : "success"} style={{ marginTop: 12 }}>{status}</p> : null}
        </div>

        <div className="card wide" id="slow-moving-report">
          <h3 style={{ marginTop: 0 }}>Slow-moving SKUs ({slowItems.length})</h3>
          {slowItems.length === 0 ? (
            <p className="muted">Run analysis to see SKUs with weak sell-through.</p>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Category</th>
                    <th>On hand</th>
                    <th>Sold</th>
                    <th>Sell-through</th>
                    <th>Days since sale</th>
                  </tr>
                </thead>
                <tbody>
                  {slowItems.map((row) => {
                    const id = pick<string>(row as Record<string, unknown>, "productId", "ProductId") ?? "";
                    const name = pick<string>(row as Record<string, unknown>, "productName", "ProductName") ?? id;
                    return (
                      <tr key={id}>
                        <td>{name}</td>
                        <td>{pick<string>(row as Record<string, unknown>, "category", "Category")}</td>
                        <td>{pick<number>(row as Record<string, unknown>, "onHandQuantity", "OnHandQuantity")}</td>
                        <td>{pick<number>(row as Record<string, unknown>, "unitsSoldInPeriod", "UnitsSoldInPeriod")}</td>
                        <td>{((pick<number>(row as Record<string, unknown>, "sellThroughRate", "SellThroughRate") ?? 0) * 100).toFixed(0)}%</td>
                        <td>{pick<number | null>(row as Record<string, unknown>, "daysSinceLastSale", "DaysSinceLastSale") ?? "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="card wide" id="pickup-visits">
          <h3 style={{ marginTop: 0 }}>Scheduled customer visits ({pickupVisits.length})</h3>
          <p className="muted">Customers who added items and chose a time to pay & collect in store.</p>
          {pickupVisits.length === 0 ? (
            <p className="muted">No upcoming visits for this store.</p>
          ) : (
            <ul className="alert-list">
              {pickupVisits.map((v) => {
                const id = v.visitId ?? v.VisitId ?? "";
                const name = v.customerFullName ?? v.CustomerFullName ?? "Customer";
                const when = v.plannedPickupAtUtc ?? v.PlannedPickupAtUtc;
                const items = v.items ?? v.Items ?? [];
                return (
                  <li key={id} className="alert-item">
                    <strong>{name}</strong>
                    {when ? (
                      <p className="muted" style={{ margin: "4px 0" }}>
                        Visiting {new Date(when).toLocaleString()}
                      </p>
                    ) : null}
                    <p className="muted" style={{ margin: "4px 0" }}>
                      {items
                        .map((i) => `${i.productName ?? i.ProductName ?? "Item"} × ${i.quantity ?? i.Quantity ?? 1}`)
                        .join(" · ")}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="card wide" id="recent-alerts">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
            <h3 style={{ margin: 0 }}>
              Recent alerts{filterLabel ? ` — ${filterLabel}` : ""} ({filteredNotifications.length})
            </h3>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {filter ? (
                <Link className="btn-secondary" href="/alerts#recent-alerts" style={{ padding: "8px 14px", fontSize: 13 }}>
                  Clear filter
                </Link>
              ) : null}
              <button className="btn" onClick={markAllRead}>Mark all read</button>
            </div>
          </div>
          {filteredNotifications.length === 0 ? (
            <p className="muted" style={{ marginTop: 12 }}>
              {filter ? "No alerts match this filter." : "No alerts yet."}
            </p>
          ) : (
            <ul className="alert-list">
              {filteredNotifications.map((n) => {
                const id = n.id ?? n.Id ?? "";
                const title = n.title ?? n.Title ?? "Alert";
                const message = (n.message ?? n.Message ?? "")
                  .replace(/\[product:[^\]]+\]\s*/i, "")
                  .replace(/\[date:[^\]]+\]\s*/i, "")
                  .replace(/\[inventory:[^\]]+\]\s*/i, "");
                const when = n.createdAtUtc ?? n.CreatedAtUtc;
                const unread = !(n.isRead ?? n.IsRead);
                return (
                  <li key={id} className={unread ? "alert-item unread" : "alert-item"}>
                    <strong>{title}</strong>
                    <p className="muted" style={{ margin: "4px 0" }}>{message}</p>
                    {when ? <span className="muted">{new Date(when).toLocaleString()}</span> : null}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
