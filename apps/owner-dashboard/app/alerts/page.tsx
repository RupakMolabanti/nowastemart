"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { apiFetch, getAccessToken } from "../../lib/api";
import { RequireFullManager } from "../../components/billing/RequireFullManager";
import { PageHeader } from "../../components/layout/PageHeader";
import { EmptyState } from "../../components/ui/EmptyState";
import { SkeletonLines } from "../../components/ui/Skeleton";
import { requestNavCountsRefresh, setNavCount } from "../../lib/navCounts";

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
  type?: string;
  Type?: string;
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

const ALERT_KINDS = [
  { filter: "expiry", type: "ExpiryAlert", label: "Expiring soon", hint: "Expires within 14 days" },
  { filter: "low-stock", type: "LowStock", label: "Low stock", hint: "5 or fewer units left" },
  { filter: "slow-moving", type: "SlowMovingStock", label: "Slow sellers", hint: "Weak sales lately" },
  { filter: "shelf", type: "ShelfVacancyRisk", label: "Shelf at risk", hint: "Selling fast today" },
] as const;

type AlertKind = (typeof ALERT_KINDS)[number];

const ALERT_TYPES = new Set<string>(ALERT_KINDS.map((k) => k.type));
const LOOKBACK_OPTIONS = [7, 14, 30, 60];

function pick<T>(obj: Record<string, unknown>, camel: string, pascal: string): T | undefined {
  return (obj[camel] ?? obj[pascal]) as T | undefined;
}

function kindForType(type: string | undefined): AlertKind | undefined {
  return ALERT_KINDS.find((k) => k.type === type);
}

function stripTags(message: string) {
  return message.replace(/\[(product|inventory|date):[^\]]+\]\s*/gi, "");
}

function dayLabel(date: Date, now: Date) {
  const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOf(now) - startOf(date)) / 86_400_000);
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  return date.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
}

export default function AlertsPage() {
  return (
    <RequireFullManager feature="Alerts">
    <Suspense
      fallback={
        <section>
          <PageHeader title="Alerts" subtitle="Loading…" />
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
  const active = ALERT_KINDS.find((k) => k.filter === searchParams.get("filter"));
  const focus = searchParams.get("focus");

  const [token] = useState<string | null>(() => getAccessToken());
  const [stores, setStores] = useState<AnyStore[]>([]);
  const [storeId, setStoreId] = useState("");
  const [lookbackDays, setLookbackDays] = useState(14);
  const [slowItems, setSlowItems] = useState<SlowItem[] | null>(null);
  const [counts, setCounts] = useState<Record<string, number> | null>(null);
  const [notifications, setNotifications] = useState<NotificationRow[]>([]);
  const [listLoaded, setListLoaded] = useState(false);
  const [showRead, setShowRead] = useState(false);
  const [pickupVisits, setPickupVisits] = useState<PickupVisitRow[]>([]);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState<"" | "check" | "mark" | "slow" | "slow-alerts">("");

  const loadCounts = useCallback(async () => {
    const res = await apiFetch("/api/notifications/unread-counts");
    if (!res.ok) return;
    const body = (await res.json()) as Record<string, number>;
    setCounts(body);
    setNavCount("alerts", ALERT_KINDS.reduce((sum, k) => sum + (body[k.type] ?? 0), 0));
  }, []);

  const loadNotifications = useCallback(async () => {
    const typeQuery = active ? `type=${active.type}` : ALERT_KINDS.map((k) => `types=${k.type}`).join("&");
    const res = await apiFetch(`/api/notifications?${typeQuery}&limit=200${showRead ? "" : "&unreadOnly=true"}`);
    if (res.ok) {
      const rows = (await res.json()) as NotificationRow[];
      setNotifications(rows.filter((n) => ALERT_TYPES.has(n.type ?? n.Type ?? "")));
    }
    setListLoaded(true);
  }, [active, showRead]);

  useEffect(() => {
    if (!token) return;
    void loadStores();
    void loadCounts();
  }, [token, loadCounts]);

  useEffect(() => {
    if (!token) return;
    setListLoaded(false);
    void loadNotifications();
  }, [token, loadNotifications]);

  async function loadStores() {
    const res = await apiFetch("/api/stores");
    if (!res.ok) return;
    const json = (await res.json()) as AnyStore[];
    setStores(json);
    const first = json?.[0]?.storeId ?? json?.[0]?.StoreId;
    if (first) setStoreId(first);
  }

  useEffect(() => {
    if (!storeId) {
      setPickupVisits([]);
      return;
    }
    void (async () => {
      const res = await apiFetch(`/api/pickupvisits?storeId=${storeId}`);
      setPickupVisits(res.ok ? ((await res.json()) as PickupVisitRow[]) : []);
    })();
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

  const groups = useMemo(() => {
    const now = new Date();
    const result: { label: string; rows: NotificationRow[] }[] = [];
    for (const n of notifications) {
      const when = n.createdAtUtc ?? n.CreatedAtUtc;
      const label = when ? dayLabel(new Date(when), now) : "Earlier";
      const last = result[result.length - 1];
      if (last && last.label === label) last.rows.push(n);
      else result.push({ label, rows: [n] });
    }
    return result;
  }, [notifications]);

  const totalUnread = counts ? ALERT_KINDS.reduce((sum, k) => sum + (counts[k.type] ?? 0), 0) : null;
  const activeUnread = active ? (counts?.[active.type] ?? null) : totalUnread;

  async function refresh() {
    await Promise.all([loadCounts(), loadNotifications()]);
  }

  async function checkNow() {
    setStatus("");
    setBusy("check");
    try {
      const res = await apiFetch("/api/inventory/run-owner-inventory-alerts", { method: "POST" });
      if (!res.ok) {
        setStatus(`Stock check failed (${res.status}).`);
        return;
      }
      const body = (await res.json()) as Record<string, unknown>;
      const num = (camel: string, pascal: string) => pick<number>(body, camel, pascal) ?? 0;
      const created =
        num("expiryAlertsCreated", "ExpiryAlertsCreated") +
        num("lowStockAlertsCreated", "LowStockAlertsCreated") +
        num("shelfVacancyAlertsCreated", "ShelfVacancyAlertsCreated");
      const cleared = num("staleAlertsCleared", "StaleAlertsCleared");
      setStatus(
        `Stock checked: ${created} new alert${created === 1 ? "" : "s"}` +
          (cleared > 0 ? `, ${cleared} outdated or duplicate alert${cleared === 1 ? "" : "s"} cleared.` : ".")
      );
      await refresh();
    } finally {
      setBusy("");
    }
  }

  async function markAllRead() {
    setStatus("");
    setBusy("mark");
    try {
      const typeQuery = active ? `type=${active.type}` : ALERT_KINDS.map((k) => `types=${k.type}`).join("&");
      const res = await apiFetch(`/api/notifications/read-all?${typeQuery}`, { method: "POST" });
      if (!res.ok) {
        setStatus(`Could not mark alerts as read (${res.status}).`);
        return;
      }
      await refresh();
    } finally {
      setBusy("");
    }
  }

  async function markRead(n: NotificationRow) {
    const id = n.id ?? n.Id;
    if (!id) return;
    const res = await apiFetch(`/api/notifications/${id}/read`, { method: "POST" });
    if (!res.ok) {
      setStatus(`Could not mark alert as read (${res.status}).`);
      return;
    }
    const type = n.type ?? n.Type ?? "";
    setNotifications((rows) =>
      showRead
        ? rows.map((r) => ((r.id ?? r.Id) === id ? { ...r, isRead: true, IsRead: true } : r))
        : rows.filter((r) => (r.id ?? r.Id) !== id)
    );
    setCounts((c) => (c && c[type] ? { ...c, [type]: c[type] - 1 } : c));
    requestNavCountsRefresh();
  }

  async function loadSlowMoving() {
    if (!storeId) return;
    setBusy("slow");
    setStatus("");
    try {
      const res = await apiFetch(`/api/inventory/slow-moving?storeId=${storeId}&days=${lookbackDays}`);
      if (!res.ok) {
        setStatus(`Could not load slow sellers (${res.status}).`);
        return;
      }
      const body = (await res.json()) as { items?: SlowItem[]; Items?: SlowItem[] };
      setSlowItems(body.items ?? body.Items ?? []);
    } finally {
      setBusy("");
    }
  }

  async function createSlowAlerts() {
    setStatus("");
    setBusy("slow-alerts");
    try {
      const res = await apiFetch(`/api/inventory/run-slow-moving-alerts?days=${lookbackDays}`, { method: "POST" });
      if (!res.ok) {
        setStatus(`Could not create slow-seller alerts (${res.status}).`);
        return;
      }
      const body = (await res.json()) as { created?: number; Created?: number };
      const created = body.created ?? body.Created ?? 0;
      setStatus(`${created} new slow-seller alert${created === 1 ? "" : "s"}.`);
      await refresh();
    } finally {
      setBusy("");
    }
  }

  if (!token) {
    return (
      <section>
        <PageHeader title="Alerts" subtitle="Sign in to review stock alerts and pickup visits." />
        <Link className="btn" href="/login">
          Go to Login
        </Link>
      </section>
    );
  }

  const isError = /fail|could not/i.test(status);

  return (
    <section>
      <PageHeader
        title="Alerts"
        subtitle="Stock that needs attention, grouped by day. Checked automatically at 6am and 9pm."
        actions={
          <>
            <button type="button" className="btn-secondary" onClick={() => void checkNow()} disabled={busy !== ""}>
              {busy === "check" ? "Checking…" : "Check stock now"}
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => void markAllRead()}
              disabled={busy !== "" || activeUnread === 0}
            >
              {busy === "mark" ? "Marking…" : active ? `Mark ${active.label.toLowerCase()} read` : "Mark all read"}
            </button>
          </>
        }
      />

      {status ? (
        <p className={isError ? "error" : "success"} style={{ marginBottom: 12 }}>
          {status}
        </p>
      ) : null}

      <nav className="alert-summary" aria-label="Alert types">
        {ALERT_KINDS.map((k) => {
          const isActive = active?.filter === k.filter;
          return (
            <Link
              key={k.filter}
              href={isActive ? "/alerts" : `/alerts?filter=${k.filter}`}
              className={isActive ? "alert-summary-card active" : "alert-summary-card"}
              aria-current={isActive ? "true" : undefined}
              scroll={false}
            >
              <strong>{counts ? (counts[k.type] ?? 0) : "–"}</strong>
              <span>{k.label}</span>
              <span className="muted">{k.hint}</span>
            </Link>
          );
        })}
      </nav>

      <div className="panel" id="recent-alerts">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
          <h3 style={{ margin: 0 }}>
            {active ? active.label : "All stock alerts"}
            {showRead ? "" : " — unread"}
          </h3>
          <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
            <label className="muted" style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
              <input type="checkbox" checked={showRead} onChange={(e) => setShowRead(e.target.checked)} />
              Show read
            </label>
            {active ? (
              <Link className="btn-secondary" href="/alerts" scroll={false}>
                Show all types
              </Link>
            ) : null}
          </div>
        </div>
        {!listLoaded ? (
          <div role="status" aria-live="polite" style={{ marginTop: 12 }}>
            <span className="sr-only">Loading alerts…</span>
            <SkeletonLines lines={4} />
          </div>
        ) : notifications.length === 0 ? (
          <EmptyState
            title={showRead ? "No alerts" : "All caught up"}
            hint={
              active
                ? `No ${showRead ? "" : "unread "}${active.label.toLowerCase()} alerts.`
                : "New expiry, low stock, slow seller, and shelf alerts will appear here."
            }
          />
        ) : (
          groups.map((g) => (
            <div key={g.label}>
              <h4 className="alert-day">
                {g.label} · {g.rows.length}
              </h4>
              <ul className="alert-list dense-list">
                {g.rows.map((n) => {
                  const id = n.id ?? n.Id ?? "";
                  const kind = kindForType(n.type ?? n.Type);
                  const when = n.createdAtUtc ?? n.CreatedAtUtc;
                  const unread = !(n.isRead ?? n.IsRead);
                  return (
                    <li key={id} className={unread ? "alert-item unread" : "alert-item"}>
                      <div className="alert-row">
                        <div className="alert-row-body">
                          <strong>{n.title ?? n.Title ?? kind?.label ?? "Alert"}</strong>
                          <p className="muted" style={{ margin: "2px 0" }}>
                            {stripTags(n.message ?? n.Message ?? "")}
                          </p>
                          <span className="muted">
                            {active ? "" : `${kind?.label ?? "Alert"} · `}
                            {when ? new Date(when).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }) : ""}
                          </span>
                        </div>
                        {unread ? (
                          <button type="button" className="btn-secondary" onClick={() => void markRead(n)}>
                            Mark read
                          </button>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))
        )}
        {listLoaded && notifications.length >= 200 ? (
          <p className="muted" style={{ marginTop: 12 }}>
            Showing the latest 200. Mark these read to see older ones.
          </p>
        ) : null}
      </div>

      <div className="panel" id="pickup-visits">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
          <h3 style={{ margin: 0 }}>Scheduled visits ({pickupVisits.length})</h3>
          {stores.length > 1 ? (
            <label className="muted" style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
              Store
              <select className="input" value={storeId} onChange={(e) => setStoreId(e.target.value)}>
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
          ) : null}
        </div>
        {pickupVisits.length === 0 ? (
          <p className="muted">No upcoming visits for this store.</p>
        ) : (
          <ul className="alert-list dense-list">
            {pickupVisits.map((v) => {
              const id = v.visitId ?? v.VisitId ?? "";
              const name = v.customerFullName ?? v.CustomerFullName ?? "Customer";
              const when = v.plannedPickupAtUtc ?? v.PlannedPickupAtUtc;
              const items = v.items ?? v.Items ?? [];
              return (
                <li key={id} className="alert-item">
                  <strong>{name}</strong>
                  {when ? (
                    <p className="muted" style={{ margin: "2px 0" }}>
                      {new Date(when).toLocaleString()}
                    </p>
                  ) : null}
                  <p className="muted" style={{ margin: "2px 0" }}>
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

      <div className="panel" id="slow-moving-report">
        <h3>Slow sellers</h3>
        <div className="toolbar">
          <label className="muted" style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
            Sales period
            <select className="input" value={lookbackDays} onChange={(e) => setLookbackDays(Number(e.target.value))}>
              {LOOKBACK_OPTIONS.map((d) => (
                <option key={d} value={d}>
                  Last {d} days
                </option>
              ))}
            </select>
          </label>
          <button className="btn-secondary" type="button" onClick={() => void loadSlowMoving()} disabled={!storeId || busy !== ""}>
            {busy === "slow" ? "Loading…" : "Show slow sellers"}
          </button>
          <button className="btn-secondary" type="button" onClick={() => void createSlowAlerts()} disabled={busy !== ""}>
            {busy === "slow-alerts" ? "Creating…" : "Create slow-seller alerts"}
          </button>
        </div>
        {slowItems === null ? (
          <p className="muted">Pick a sales period and select Show slow sellers to see products with weak sales.</p>
        ) : slowItems.length === 0 ? (
          <p className="muted">No slow sellers in the last {lookbackDays} days.</p>
        ) : (
          <div className="data-table-wrap">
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
                      <td>
                        {((pick<number>(row as Record<string, unknown>, "sellThroughRate", "SellThroughRate") ?? 0) * 100).toFixed(0)}%
                      </td>
                      <td>{pick<number | null>(row as Record<string, unknown>, "daysSinceLastSale", "DaysSinceLastSale") ?? "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
