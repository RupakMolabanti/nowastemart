"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { PageHeader } from "../components/layout/PageHeader";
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

export default function HomePage() {
  const [overview, setOverview] = useState<Overview | null>(null);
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
        subtitle="Monitor expiring stock, low inventory, and sell-through from one premium control center."
      />

      <div className="grid">
        <div className="card kpi card-kpi card-kpi-accent">
          <span className="kpi-icon" aria-hidden>
            ⏳
          </span>
          <div className="muted">Expiring within 14 days</div>
          <div className="stat">{token ? expiring : "—"}</div>
          <div className="muted">
            {token ? `${unreadExpiry} unread expiry alert(s)` : "Lots with stock expiring soon."}
          </div>
        </div>

        <div className="card kpi card-kpi card-kpi-accent">
          <span className="kpi-icon" aria-hidden>
            📦
          </span>
          <div className="muted">Low stock alerts</div>
          <div className="stat">{token ? unreadLowStock : "—"}</div>
          <div className="muted">Unread — 5 or fewer units on hand.</div>
        </div>

        <div className="card kpi card-kpi card-kpi-accent">
          <span className="kpi-icon" aria-hidden>
            📉
          </span>
          <div className="muted">Slow-mover alerts</div>
          <div className="stat">{token ? unread : "—"}</div>
          <div className="muted">Based on POS sell-through over 14 days.</div>
        </div>

        <div className="card kpi card-kpi card-kpi-accent">
          <span className="kpi-icon" aria-hidden>
            🛒
          </span>
          <div className="muted">Shelf vacancy alerts</div>
          <div className="stat">{token ? unreadShelfVacancy : "—"}</div>
          <div className="muted">Unread — more than 7 sold today.</div>
        </div>

        <div className="card kpi card-kpi card-kpi-accent">
          <span className="kpi-icon" aria-hidden>
            ▥
          </span>
          <div className="muted">Open to-dos</div>
          <div className="stat">{token ? openTodos : "—"}</div>
          <div className="muted">Tasks across your stores.</div>
        </div>

        <div className="card kpi card-kpi">
          <span className="kpi-icon" aria-hidden>
            ✎
          </span>
          <div className="muted">Pending expiry setup</div>
          <div className="stat">{token ? pendingExpiry : "—"}</div>
          <div className="muted">SKUs synced without expiry — set in Inventory.</div>
        </div>

        <div className="card kpi card-kpi">
          <span className="kpi-icon" aria-hidden>
            🏷
          </span>
          <div className="muted">Slow-moving SKUs</div>
          <div className="stat">{token ? slow : "—"}</div>
          <div className="muted">Across stores you can access.</div>
        </div>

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
