"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { PageHeader } from "../components/layout/PageHeader";
import { KpiLink } from "../components/overview/KpiLink";
import { WindowsStartupPanel } from "../components/WindowsStartupPanel";
import { apiFetch, getAccessToken } from "../lib/api";

type Overview = {
  slowMovingSkuCount?: number;
  SlowMovingSkuCount?: number;
  unreadSlowMovingAlerts?: number;
  UnreadSlowMovingAlerts?: number;
  expiringWithinTwoWeeksCount?: number;
  ExpiringWithinTwoWeeksCount?: number;
  unreadExpiryAlerts?: number;
  UnreadExpiryAlerts?: number;
  unreadLowStockAlerts?: number;
  UnreadLowStockAlerts?: number;
  unreadShelfVacancyAlerts?: number;
  UnreadShelfVacancyAlerts?: number;
  openTodoCount?: number;
  OpenTodoCount?: number;
  pendingExpiryCount?: number;
  PendingExpiryCount?: number;
};

function setRangeDays(days: number) {
  const to = new Date();
  const from = new Date();
  from.setUTCDate(from.getUTCDate() - days);
  return {
    from: from.toISOString().slice(0, 10),
    to: to.toISOString().slice(0, 10),
  };
}

export default function HomePage() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [reorderCount, setReorderCount] = useState<number | null>(null);
  const [token, setToken] = useState<string | null>(null);

  useEffect(() => {
    const t = getAccessToken();
    setToken(t);
    if (!t) return;

    apiFetch("/api/inventory/overview")
      .then(async (res) => {
        if (res.ok) setOverview((await res.json()) as Overview);
      })
      .catch(() => setOverview(null));

    void (async () => {
      try {
        const storesRes = await apiFetch("/api/stores");
        if (!storesRes.ok) return;
        const stores = (await storesRes.json()) as { storeId?: string; StoreId?: string }[];
        const storeId = stores[0]?.storeId ?? stores[0]?.StoreId;
        if (!storeId) return;

        const { from, to } = setRangeDays(30);
        const params = new URLSearchParams({
          from: new Date(`${from}T00:00:00Z`).toISOString(),
          to: new Date(`${to}T23:59:59Z`).toISOString(),
        });
        const res = await apiFetch(`/api/analytics/stores/${storeId}/order-suggestions?${params}`);
        if (!res.ok) return;
        const body = (await res.json()) as { orderNow?: unknown[]; OrderNow?: unknown[] };
        const orderNow = body.orderNow ?? body.OrderNow ?? [];
        setReorderCount(orderNow.length);
      } catch {
        setReorderCount(null);
      }
    })();
  }, []);

  const slow = overview?.slowMovingSkuCount ?? overview?.SlowMovingSkuCount ?? 0;
  const unread = overview?.unreadSlowMovingAlerts ?? overview?.UnreadSlowMovingAlerts ?? 0;
  const expiring = overview?.expiringWithinTwoWeeksCount ?? overview?.ExpiringWithinTwoWeeksCount ?? 0;
  const unreadExpiry = overview?.unreadExpiryAlerts ?? overview?.UnreadExpiryAlerts ?? 0;
  const unreadLowStock = overview?.unreadLowStockAlerts ?? overview?.UnreadLowStockAlerts ?? 0;
  const unreadShelfVacancy = overview?.unreadShelfVacancyAlerts ?? overview?.UnreadShelfVacancyAlerts ?? 0;
  const openTodos = overview?.openTodoCount ?? overview?.OpenTodoCount ?? 0;
  const pendingExpiry = overview?.pendingExpiryCount ?? overview?.PendingExpiryCount ?? 0;

  return (
    <section>
      <PageHeader
        badge="Live operations"
        title="Operations overview"
        subtitle="Monitor expiring stock, low inventory, and sell-through from one premium control center. Click any metric for details."
      />

      <div className="grid">
        <KpiLink
          href="/analytics?focus=catalog-expiring"
          icon="⏳"
          label="Expiring within 14 days"
          value={token ? expiring : "—"}
          detail={token ? `${unreadExpiry} unread expiry alert(s) · catalog & expiry buckets` : "Lots with stock expiring soon."}
          accent
          disabled={!token}
        />

        <KpiLink
          href="/alerts?filter=low-stock#recent-alerts"
          icon="📦"
          label="Low stock alerts"
          value={token ? unreadLowStock : "—"}
          detail="Unread — 5 or fewer units on hand."
          accent
          disabled={!token}
        />

        <KpiLink
          href="/alerts?filter=slow-moving#recent-alerts"
          icon="📉"
          label="Slow-mover alerts"
          value={token ? unread : "—"}
          detail="Based on POS sell-through over 14 days."
          accent
          disabled={!token}
        />

        <KpiLink
          href="/alerts?filter=shelf#recent-alerts"
          icon="🛒"
          label="Shelf vacancy alerts"
          value={token ? unreadShelfVacancy : "—"}
          detail="Unread — more than 7 sold today."
          accent
          disabled={!token}
        />

        <KpiLink
          href="/analytics?focus=order-suggestions"
          icon="📋"
          label="Stock suggestions"
          value={token ? (reorderCount ?? "…") : "—"}
          detail={token ? "Products to reorder based on last 30 days of sales." : "Reorder suggestions from sales trends."}
          accent
          disabled={!token}
        />

        <KpiLink
          href="/todos"
          icon="▥"
          label="Open to-dos"
          value={token ? openTodos : "—"}
          detail="Tasks across your stores."
          accent
          disabled={!token}
        />

        <KpiLink
          href="/inventory#pending-expiry"
          icon="✎"
          label="Pending expiry setup"
          value={token ? pendingExpiry : "—"}
          detail="Products synced without expiry — set in Inventory."
          disabled={!token}
        />

        <KpiLink
          href="/alerts?focus=slow-moving#slow-moving-report"
          icon="🏷"
          label="Slow-moving products"
          value={token ? slow : "—"}
          detail="Full slow-mover analysis across your stores."
          disabled={!token}
        />

        <div className="card kpi card-kpi">
          <span className="kpi-icon" aria-hidden>
            ◉
          </span>
          <div className="muted">System status</div>
          <div className="stat" style={{ fontSize: "1.65rem" }}>
            {token ? "Live" : "—"}
          </div>
          {token ? (
            <div className="status-pill" style={{ marginTop: 10, width: "fit-content" }}>
              Alerts active
            </div>
          ) : (
            <div className="muted">Login required</div>
          )}
        </div>

        <div className="card wide">
          <h3 style={{ marginTop: 0, fontFamily: "var(--font-display)", fontWeight: 500, fontSize: "1.35rem" }}>
            Action shortcuts
          </h3>
          <p className="muted">Jump into high-impact actions your team runs daily.</p>
          <div className="shortcut-grid">
            <Link className="btn" href="/products">
              Browse products
            </Link>
            <Link className="btn-secondary" href="/inventory">
              Set expiry
            </Link>
            <Link className="btn-secondary" href="/todos">
              To-do list
            </Link>
            <Link className="btn-secondary" href="/alerts">
              Stock alerts
            </Link>
            <Link className="btn-secondary" href="/analytics?focus=order-suggestions">
              Stock suggestions
            </Link>
            <Link className="btn-secondary" href="/campaigns">
              Promotions
            </Link>
            <Link className="btn-secondary" href="/analytics">
              View trends
            </Link>
          </div>
        </div>

        <WindowsStartupPanel />
      </div>
    </section>
  );
}
