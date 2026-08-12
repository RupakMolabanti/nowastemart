"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { PageHeader } from "../components/layout/PageHeader";
import { KpiLink } from "../components/overview/KpiLink";
import { OverviewCustomizePanel } from "../components/overview/OverviewCustomizePanel";
import { OverviewPreviewCard } from "../components/overview/OverviewPreviewCard";
import { WindowsStartupPanel } from "../components/WindowsStartupPanel";
import { apiFetch, getAccessToken } from "../lib/api";
import {
  DEFAULT_OVERVIEW_LAYOUT,
  loadOverviewLayout,
  toggleOverviewWidget,
  type OverviewLayout,
  type OverviewWidgetId,
} from "../lib/overviewLayout";

type LowStockRestockSuggestion = {
  productId?: string;
  ProductId?: string;
  productName?: string;
  ProductName?: string;
  availableQty?: number;
  AvailableQty?: number;
  sameLine?: string;
  SameLine?: string;
  alternativeKind?: string | null;
  AlternativeKind?: string | null;
  alternativeLine?: string | null;
  AlternativeLine?: string | null;
};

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
  scheduledPickupCount?: number;
  ScheduledPickupCount?: number;
  expiryWasteAvoidedAudLast30Days?: number;
  ExpiryWasteAvoidedAudLast30Days?: number;
  expiryAlertSavedUnitsLast30Days?: number;
  ExpiryAlertSavedUnitsLast30Days?: number;
  expiryCustomerDiscountAudLast30Days?: number;
  ExpiryCustomerDiscountAudLast30Days?: number;
  lowStockRestockSuggestions?: LowStockRestockSuggestion[];
  LowStockRestockSuggestions?: LowStockRestockSuggestion[];
};

type OwnerTask = {
  id?: string;
  Id?: string;
  title?: string;
  Title?: string;
  dueDate?: string;
  DueDate?: string;
  isCompleted?: boolean;
  IsCompleted?: boolean;
};

type NotificationRow = {
  id?: string;
  Id?: string;
  title?: string;
  Title?: string;
  message?: string;
  Message?: string;
};

type OrderSuggestionLine = {
  productLabel?: string;
  ProductLabel?: string;
  suggestedOrderQty?: number;
  SuggestedOrderQty?: number;
  stockOnHand?: number | null;
  StockOnHand?: number | null;
  reason?: string;
  Reason?: string;
};

type OrderRow = {
  orderId?: string;
  OrderId?: string;
  status?: string;
  Status?: string;
  customerFullName?: string;
  CustomerFullName?: string;
  totalAmount?: number;
  TotalAmount?: number;
  placedAtUtc?: string;
  PlacedAtUtc?: string;
  fulfillmentType?: number;
  FulfillmentType?: number;
};

const PREVIEW_LIMIT = 4;
const FULFILLMENT = ["Pickup", "Store delivery", "Courier"];

function setRangeDays(days: number) {
  const to = new Date();
  const from = new Date();
  from.setUTCDate(from.getUTCDate() - days);
  return {
    from: from.toISOString().slice(0, 10),
    to: to.toISOString().slice(0, 10),
  };
}

function stripAlertTag(message: string) {
  const tagEnd = message.indexOf("]");
  if (tagEnd > 0 && message.startsWith("[")) {
    return message.slice(tagEnd + 1).trim();
  }
  return message;
}

function formatAud(amount: number) {
  return new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD" }).format(amount);
}

export default function HomePage() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);

  const [todos, setTodos] = useState<OwnerTask[]>([]);
  const [expiryAlerts, setExpiryAlerts] = useState<NotificationRow[]>([]);
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [activeOrderTotal, setActiveOrderTotal] = useState(0);
  const [suggestions, setSuggestions] = useState<OrderSuggestionLine[]>([]);
  const [suggestionTotal, setSuggestionTotal] = useState(0);
  const [layout, setLayout] = useState<OverviewLayout>(DEFAULT_OVERVIEW_LAYOUT);
  const [customizeOpen, setCustomizeOpen] = useState(false);

  function onToggleWidget(id: OverviewWidgetId) {
    setLayout((current) => toggleOverviewWidget(current, id));
  }

  useEffect(() => {
    if (!layout.todos || !token || todos.length > 0) return;
    void (async () => {
      try {
        const storesRes = await apiFetch("/api/stores");
        if (!storesRes.ok) return;
        const stores = (await storesRes.json()) as { storeId?: string; StoreId?: string }[];
        const storeId = stores[0]?.storeId ?? stores[0]?.StoreId;
        if (!storeId) return;
        const tasksRes = await apiFetch(`/api/owner-tasks?storeId=${storeId}&includeCompleted=false`);
        if (!tasksRes.ok) return;
        const body = (await tasksRes.json()) as OwnerTask[];
        setTodos(
          (Array.isArray(body) ? body : [])
            .filter((task) => !(task.isCompleted ?? task.IsCompleted))
            .slice(0, PREVIEW_LIMIT)
        );
      } catch {
        /* keep empty preview */
      }
    })();
  }, [layout.todos, token, todos.length]);

  useEffect(() => {
    const nextLayout = loadOverviewLayout();
    setLayout(nextLayout);
    const t = getAccessToken();
    setToken(t);
    if (!t) return;

    apiFetch("/api/inventory/overview")
      .then(async (res) => {
        if (res.ok) setOverview((await res.json()) as Overview);
      })
      .catch(() => setOverview(null));

    void (async () => {
      setLoadingPreview(true);
      try {
        const storesRes = await apiFetch("/api/stores");
        if (!storesRes.ok) return;
        const stores = (await storesRes.json()) as { storeId?: string; StoreId?: string }[];
        const storeId = stores[0]?.storeId ?? stores[0]?.StoreId;
        if (!storeId) return;

        const { from, to } = setRangeDays(30);
        const suggestionParams = new URLSearchParams({
          from: new Date(`${from}T00:00:00Z`).toISOString(),
          to: new Date(`${to}T23:59:59Z`).toISOString(),
        });

        const [tasksRes, expiryRes, ordersRes, suggestionsRes] = await Promise.all([
          nextLayout.todos
            ? apiFetch(`/api/owner-tasks?storeId=${storeId}&includeCompleted=false`)
            : Promise.resolve(null),
          apiFetch("/api/notifications?type=0&limit=8"),
          apiFetch(`/api/orders?storeId=${storeId}`),
          apiFetch(`/api/analytics/stores/${storeId}/order-suggestions?${suggestionParams}`),
        ]);

        if (tasksRes?.ok) {
          const body = (await tasksRes.json()) as OwnerTask[];
          setTodos(
            (Array.isArray(body) ? body : [])
              .filter((t) => !(t.isCompleted ?? t.IsCompleted))
              .slice(0, PREVIEW_LIMIT)
          );
        }

        if (expiryRes.ok) {
          const body = (await expiryRes.json()) as NotificationRow[];
          setExpiryAlerts((Array.isArray(body) ? body : []).slice(0, PREVIEW_LIMIT));
        }

        if (ordersRes.ok) {
          const body = (await ordersRes.json()) as OrderRow[];
          const active = (Array.isArray(body) ? body : []).filter((o) => {
            const status = (o.status ?? o.Status ?? "").toLowerCase();
            return status !== "delivered" && status !== "cancelled";
          });
          setActiveOrderTotal(active.length);
          setOrders(active.slice(0, PREVIEW_LIMIT));
        }

        if (suggestionsRes.ok) {
          const body = (await suggestionsRes.json()) as {
            orderNow?: OrderSuggestionLine[];
            OrderNow?: OrderSuggestionLine[];
          };
          const orderNow = body.orderNow ?? body.OrderNow ?? [];
          setSuggestionTotal(orderNow.length);
          setSuggestions(orderNow.slice(0, PREVIEW_LIMIT));
        }
      } catch {
        // Preview panels stay empty; count KPIs still load from overview.
      } finally {
        setLoadingPreview(false);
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
  const scheduledPickups = overview?.scheduledPickupCount ?? overview?.ScheduledPickupCount ?? 0;
  const wasteAvoided =
    overview?.expiryWasteAvoidedAudLast30Days ?? overview?.ExpiryWasteAvoidedAudLast30Days ?? 0;
  const savedUnits =
    overview?.expiryAlertSavedUnitsLast30Days ?? overview?.ExpiryAlertSavedUnitsLast30Days ?? 0;
  const customerDiscount =
    overview?.expiryCustomerDiscountAudLast30Days ?? overview?.ExpiryCustomerDiscountAudLast30Days ?? 0;
  const lowStockRestock =
    overview?.lowStockRestockSuggestions ?? overview?.LowStockRestockSuggestions ?? [];

  return (
    <section>
      <PageHeader
        badge="Live operations"
        title="Operations overview"
        subtitle="Start with what needs action today. Scroll for the rest of your store metrics."
        actions={
          <button
            type="button"
            className="btn-secondary"
            onClick={() => setCustomizeOpen((open) => !open)}
          >
            {customizeOpen ? "Close layout" : "Customize overview"}
          </button>
        }
      />

      <OverviewCustomizePanel
        open={customizeOpen}
        layout={layout}
        onToggle={onToggleWidget}
        onClose={() => setCustomizeOpen(false)}
      />

      {token && layout.savings ? (
        <div className="card overview-savings-banner" role="region" aria-label="Expiry alert savings">
          <div className="overview-savings-copy">
            <p className="overview-savings-eyebrow">Expiry alerts · last 30 days</p>
            <h2 className="overview-savings-title">You saved {formatAud(wasteAvoided)}</h2>
            <p className="muted overview-savings-detail">
              {savedUnits > 0
                ? `${savedUnits} near-expiry unit${savedUnits === 1 ? "" : "s"} sold after alerts — value kept from waste.`
                : "When near-expiry stock sells after an expiry alert, the recovered value shows up here."}
              {customerDiscount > 0
                ? ` Shoppers also got ${formatAud(customerDiscount)} off on those sales.`
                : ""}
            </p>
          </div>
          <Link className="btn-secondary overview-savings-link" href="/analytics?focus=catalog-expiring">
            View expiring stock
          </Link>
        </div>
      ) : null}

      {layout.todos || layout.expiry || layout.restock || layout.orders || layout.suggestions ? (
      <div className="overview-spotlight">
        {layout.todos ? (
        <OverviewPreviewCard
          title="To-do list"
          countLabel={token ? `${openTodos} open task${openTodos === 1 ? "" : "s"}` : "Login required"}
          href="/todos"
          emptyText="No open tasks right now."
          loading={Boolean(token) && loadingPreview}
        >
          {todos.length
            ? todos.map((task) => {
                const id = task.id ?? task.Id ?? "";
                const title = task.title ?? task.Title ?? "Task";
                const due = task.dueDate ?? task.DueDate;
                return (
                  <li key={id}>
                    <strong>{title}</strong>
                    {due ? <span className="muted">Due {due}</span> : <span className="muted">No due date</span>}
                  </li>
                );
              })
            : null}
        </OverviewPreviewCard>
        ) : null}

        {layout.expiry ? (
        <OverviewPreviewCard
          title="Expiry alerts"
          countLabel={
            token
              ? `${expiring} lot${expiring === 1 ? "" : "s"} within 14 days · ${unreadExpiry} unread`
              : "Login required"
          }
          href="/analytics?focus=catalog-expiring"
          emptyText="No expiry alerts to show."
          loading={Boolean(token) && loadingPreview}
        >
          {expiryAlerts.length
            ? expiryAlerts.map((alert) => {
                const id = alert.id ?? alert.Id ?? "";
                const message = stripAlertTag(alert.message ?? alert.Message ?? "Expiry alert");
                return (
                  <li key={id}>
                    <strong>{alert.title ?? alert.Title ?? "Expiry"}</strong>
                    <span className="muted">{message}</span>
                  </li>
                );
              })
            : null}
        </OverviewPreviewCard>
        ) : null}

        {layout.restock ? (
        <OverviewPreviewCard
          title="Low stock restock"
          countLabel={
            token
              ? lowStockRestock.length > 0
                ? `${lowStockRestock.length} product${lowStockRestock.length === 1 ? "" : "s"} · same brand & cheaper options`
                : `${unreadLowStock} unread alert${unreadLowStock === 1 ? "" : "s"}`
              : "Login required"
          }
          href="/alerts?filter=low-stock#recent-alerts"
          emptyText="No low-stock products right now."
          loading={Boolean(token) && !overview}
        >
          {lowStockRestock.length
            ? lowStockRestock.map((row) => {
                const id = row.productId ?? row.ProductId ?? "";
                const name = row.productName ?? row.ProductName ?? "Product";
                const qty = row.availableQty ?? row.AvailableQty ?? 0;
                const same = row.sameLine ?? row.SameLine ?? "";
                const altKind = row.alternativeKind ?? row.AlternativeKind;
                const altLine = row.alternativeLine ?? row.AlternativeLine;
                return (
                  <li key={id}>
                    <strong>
                      {name} · {qty} left
                    </strong>
                    <span className="muted">Same: {same}</span>
                    {altKind && altLine ? (
                      <span className="muted">
                        {altKind}: {altLine}
                      </span>
                    ) : null}
                  </li>
                );
              })
            : null}
        </OverviewPreviewCard>
        ) : null}

        {layout.orders ? (
        <OverviewPreviewCard
          title="Customer orders"
          countLabel={
            token
              ? `${activeOrderTotal} active · ${scheduledPickups} awaiting pickup`
              : "Login required"
          }
          href="/orders"
          emptyText="No active customer orders."
          loading={Boolean(token) && loadingPreview}
        >
          {orders.length
            ? orders.map((order) => {
                const id = order.orderId ?? order.OrderId ?? "";
                const name = order.customerFullName ?? order.CustomerFullName ?? "Customer";
                const status = order.status ?? order.Status ?? "Placed";
                const fulfillment = FULFILLMENT[order.fulfillmentType ?? order.FulfillmentType ?? 0] ?? "Order";
                const total = order.totalAmount ?? order.TotalAmount;
                return (
                  <li key={id}>
                    <strong>
                      {name} · {status}
                    </strong>
                    <span className="muted">
                      {fulfillment}
                      {typeof total === "number" ? ` · ${formatAud(total)}` : ""}
                    </span>
                  </li>
                );
              })
            : null}
        </OverviewPreviewCard>
        ) : null}

        {layout.suggestions ? (
        <OverviewPreviewCard
          title="Stock suggestions"
          countLabel={
            token
              ? `${suggestionTotal} product${suggestionTotal === 1 ? "" : "s"} to reorder`
              : "Login required"
          }
          href="/analytics?focus=order-suggestions"
          emptyText="No reorder suggestions for the last 30 days."
          loading={Boolean(token) && loadingPreview}
        >
          {suggestions.length
            ? suggestions.map((row, index) => {
                const label = row.productLabel ?? row.ProductLabel ?? "Product";
                const qty = row.suggestedOrderQty ?? row.SuggestedOrderQty ?? 0;
                const stock = row.stockOnHand ?? row.StockOnHand;
                return (
                  <li key={`${label}-${index}`}>
                    <strong>
                      {label} · order {qty}
                    </strong>
                    <span className="muted">
                      {stock != null ? `On hand ${stock}` : "Stock n/a"}
                      {row.reason ?? row.Reason ? ` · ${row.reason ?? row.Reason}` : ""}
                    </span>
                  </li>
                );
              })
            : null}
        </OverviewPreviewCard>
        ) : null}
      </div>
      ) : null}

      {layout.metrics ? (
      <div className="overview-more-section">
        <h2 className="overview-more-heading">More metrics</h2>
        <p className="muted overview-more-sub">Everything else at a glance — tap through for details.</p>

        <div className="grid">
          <KpiLink
            href="/alerts?filter=low-stock#recent-alerts"
            icon="📦"
            label="Low stock alerts"
            value={token ? unreadLowStock : "—"}
            detail="Unread — 5 or fewer units on hand."
            disabled={!token}
          />

          <KpiLink
            href="/alerts?filter=slow-moving#recent-alerts"
            icon="📉"
            label="Slow-mover alerts"
            value={token ? unread : "—"}
            detail="Unread — based on 14-day sell-through."
            disabled={!token}
          />

          <KpiLink
            href="/alerts?filter=shelf#recent-alerts"
            icon="🛒"
            label="Shelf vacancy alerts"
            value={token ? unreadShelfVacancy : "—"}
            detail="Unread — more than 7 sold today."
            disabled={!token}
          />

          <KpiLink
            href="/inventory#pending-expiry"
            icon="✎"
            label="Pending expiry setup"
            value={token ? pendingExpiry : "—"}
            detail="Products synced without expiry."
            disabled={!token}
          />

          <KpiLink
            href="/alerts?focus=slow-moving#slow-moving-report"
            icon="🏷"
            label="Slow-moving products"
            value={token ? slow : "—"}
            detail="Full slow-mover analysis."
            disabled={!token}
          />

          <KpiLink
            href="/alerts#pickup-visits"
            icon="🛍"
            label="Awaiting pickup"
            value={token ? scheduledPickups : "—"}
            detail="Scheduled in-store collections."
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
      </div>
      ) : null}
    </section>
  );
}
