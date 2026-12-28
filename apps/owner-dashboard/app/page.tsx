"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { PageHeader } from "../components/layout/PageHeader";
import { OverviewCustomizePanel } from "../components/overview/OverviewCustomizePanel";
import { WindowsStartupPanel } from "../components/WindowsStartupPanel";
import { SkeletonLines } from "../components/ui/Skeleton";
import { apiFetch, getAccessToken } from "../lib/api";
import { HIDDEN_MANAGER_FEATURES } from "../lib/hiddenManagerFeatures";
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
  fulfillmentType?: number;
  FulfillmentType?: number;
};

const PREVIEW_LIMIT = 5;

type PreviewSection = "orders" | "expiry" | "todos" | "suggestions";
const FULFILLMENT = ["Pickup", "Store delivery", "DoorDash"];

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

function TileSkeleton() {
  return <span className="skeleton-bar" style={{ display: "inline-block", width: 48, height: 22 }} aria-hidden />;
}

function formatAud(amount: number) {
  return new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD" }).format(amount);
}

export default function HomePage() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [overviewLoaded, setOverviewLoaded] = useState(false);
  const [previewLoaded, setPreviewLoaded] = useState<Record<PreviewSection, boolean>>({
    orders: false,
    expiry: false,
    todos: false,
    suggestions: false,
  });
  const [todos, setTodos] = useState<OwnerTask[]>([]);
  const [expiryAlerts, setExpiryAlerts] = useState<NotificationRow[]>([]);
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [activeOrderTotal, setActiveOrderTotal] = useState(0);
  const [suggestions, setSuggestions] = useState<OrderSuggestionLine[]>([]);
  const [layout, setLayout] = useState<OverviewLayout>(DEFAULT_OVERVIEW_LAYOUT);
  const [customizeOpen, setCustomizeOpen] = useState(false);

  function onToggleWidget(id: OverviewWidgetId) {
    setLayout((current) => toggleOverviewWidget(current, id));
  }

  useEffect(() => {
    const nextLayout = loadOverviewLayout();
    setLayout(nextLayout);
    if (!getAccessToken()) return;

    apiFetch("/api/inventory/overview")
      .then(async (res) => {
        if (res.ok) setOverview((await res.json()) as Overview);
      })
      .catch(() => setOverview(null))
      .finally(() => setOverviewLoaded(true));

    const markLoaded = (section: PreviewSection) => setPreviewLoaded((current) => ({ ...current, [section]: true }));

    // Each preview fills in as soon as its own request returns; the slow order-suggestions call no longer holds the rest back.
    async function loadSection<T>(section: PreviewSection, path: string, apply: (body: T) => void) {
      try {
        const res = await apiFetch(path);
        if (res.ok) apply((await res.json()) as T);
      } catch {
        /* keep empty */
      } finally {
        markLoaded(section);
      }
    }

    void (async () => {
      let storeId: string | undefined;
      try {
        const storesRes = await apiFetch("/api/stores");
        if (storesRes.ok) {
          const stores = (await storesRes.json()) as { storeId?: string; StoreId?: string }[];
          storeId = stores[0]?.storeId ?? stores[0]?.StoreId;
        }
      } catch {
        /* handled below */
      }
      if (!storeId) {
        setPreviewLoaded({ orders: true, expiry: true, todos: true, suggestions: true });
        return;
      }

      const { from, to } = setRangeDays(30);
      const suggestionParams = new URLSearchParams({
        from: new Date(`${from}T00:00:00Z`).toISOString(),
        to: new Date(`${to}T23:59:59Z`).toISOString(),
      });

      if (!HIDDEN_MANAGER_FEATURES.todos) {
        void loadSection<OwnerTask[]>("todos", `/api/owner-tasks?storeId=${storeId}&includeCompleted=false`, (body) =>
          setTodos(
            (Array.isArray(body) ? body : [])
              .filter((task) => !(task.isCompleted ?? task.IsCompleted))
              .slice(0, PREVIEW_LIMIT)
          )
        );
      } else {
        markLoaded("todos");
      }

      void loadSection<NotificationRow[]>("expiry", "/api/notifications?type=0&limit=8", (body) =>
        setExpiryAlerts((Array.isArray(body) ? body : []).slice(0, PREVIEW_LIMIT))
      );

      void loadSection<OrderRow[]>("orders", `/api/orders?storeId=${storeId}`, (body) => {
        const active = (Array.isArray(body) ? body : []).filter((o) => {
          const status = (o.status ?? o.Status ?? "").toLowerCase();
          return status !== "delivered" && status !== "cancelled";
        });
        setActiveOrderTotal(active.length);
        setOrders(active.slice(0, PREVIEW_LIMIT));
      });

      void loadSection<{ orderNow?: OrderSuggestionLine[]; OrderNow?: OrderSuggestionLine[] }>(
        "suggestions",
        `/api/analytics/stores/${storeId}/order-suggestions?${suggestionParams}`,
        (body) => setSuggestions((body.orderNow ?? body.OrderNow ?? []).slice(0, PREVIEW_LIMIT))
      );
    })();
  }, []);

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
  const lowStockRestock =
    overview?.lowStockRestockSuggestions ?? overview?.LowStockRestockSuggestions ?? [];
  const totalUnreadAlerts = unread + unreadExpiry + unreadLowStock + unreadShelfVacancy;

  return (
    <section>
      <PageHeader
        title="Needs attention"
        subtitle={
          HIDDEN_MANAGER_FEATURES.todos
            ? "Open work first — orders, alerts, and restock."
            : "Open work first — orders, alerts, restock, and tasks."
        }
        actions={
          <button
            type="button"
            className="btn-secondary"
            onClick={() => setCustomizeOpen((open) => !open)}
          >
            {customizeOpen ? "Close" : "Customize"}
          </button>
        }
      />

      <OverviewCustomizePanel
        open={customizeOpen}
        layout={layout}
        onToggle={onToggleWidget}
        onClose={() => setCustomizeOpen(false)}
      />

      <div className="attention-grid" aria-label="Attention queue">
        <Link className="attention-tile" href="/orders">
          <span className="label">Active orders</span>
          <span className="value">{!previewLoaded.orders ? <TileSkeleton /> : activeOrderTotal}</span>
          <span className="hint">{overviewLoaded ? `${scheduledPickups} awaiting pickup` : "\u00a0"}</span>
        </Link>
        <Link className="attention-tile" href="/alerts">
          <span className="label">Unread alerts</span>
          <span className="value">{overviewLoaded ? totalUnreadAlerts : <TileSkeleton />}</span>
          <span className="hint">
            {overviewLoaded ? `${unreadLowStock} low · ${unreadExpiry} expiry · ${unread} slow` : "\u00a0"}
          </span>
        </Link>
        <Link className="attention-tile" href="/inventory#pending-expiry">
          <span className="label">Expiry / stock</span>
          <span className="value">{overviewLoaded ? expiring : <TileSkeleton />}</span>
          <span className="hint">{overviewLoaded ? `${pendingExpiry} pending expiry setup` : "\u00a0"}</span>
        </Link>
        {HIDDEN_MANAGER_FEATURES.todos ? null : (
          <Link className="attention-tile" href="/todos">
            <span className="label">Open to-dos</span>
            <span className="value">{overviewLoaded ? openTodos : <TileSkeleton />}</span>
            <span className="hint">Tasks due for your store</span>
          </Link>
        )}
      </div>

      <div className="action-lists">
        {(layout.orders ?? true) ? (
          <div className="action-list">
            <div className="action-list-head">
              <h2>Open orders</h2>
              <Link href="/orders">View all</Link>
            </div>
            {!previewLoaded.orders ? (
              <SkeletonLines lines={3} />
            ) : orders.length === 0 ? (
              <p className="muted">No active orders.</p>
            ) : (
              <ul>
                {orders.map((order) => {
                  const id = order.orderId ?? order.OrderId ?? "";
                  const name = order.customerFullName ?? order.CustomerFullName ?? "Customer";
                  const status = order.status ?? order.Status ?? "Placed";
                  const fulfillment =
                    FULFILLMENT[order.fulfillmentType ?? order.FulfillmentType ?? 0] ?? "Order";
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
                })}
              </ul>
            )}
          </div>
        ) : null}

        {(layout.expiry ?? true) ? (
          <div className="action-list">
            <div className="action-list-head">
              <h2>Alerts</h2>
              <Link href="/alerts">View all</Link>
            </div>
            {!previewLoaded.expiry ? (
              <SkeletonLines lines={3} />
            ) : expiryAlerts.length === 0 ? (
              <p className="muted">No recent expiry alerts.</p>
            ) : (
              <ul>
                {expiryAlerts.map((alert) => {
                  const id = alert.id ?? alert.Id ?? "";
                  const message = stripAlertTag(alert.message ?? alert.Message ?? "Alert");
                  return (
                    <li key={id}>
                      <strong>{alert.title ?? alert.Title ?? "Alert"}</strong>
                      <span className="muted">{message}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ) : null}

        {!HIDDEN_MANAGER_FEATURES.todos && (layout.todos ?? true) ? (
          <div className="action-list">
            <div className="action-list-head">
              <h2>To-dos</h2>
              <Link href="/todos">View all</Link>
            </div>
            {!previewLoaded.todos ? (
              <SkeletonLines lines={3} />
            ) : todos.length === 0 ? (
              <p className="muted">No open tasks.</p>
            ) : (
              <ul>
                {todos.map((task) => {
                  const id = task.id ?? task.Id ?? "";
                  const title = task.title ?? task.Title ?? "Task";
                  const due = task.dueDate ?? task.DueDate;
                  return (
                    <li key={id}>
                      <strong>{title}</strong>
                      <span className="muted">{due ? `Due ${due}` : "No due date"}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ) : null}

        {(layout.restock ?? true) ? (
          <div className="action-list">
            <div className="action-list-head">
              <h2>Restock suggestions</h2>
              <Link href="/alerts?filter=low-stock#recent-alerts">View all</Link>
            </div>
            {lowStockRestock.length === 0 && (!overviewLoaded || !previewLoaded.suggestions) ? (
              <SkeletonLines lines={3} />
            ) : lowStockRestock.length === 0 && suggestions.length === 0 ? (
              <p className="muted">No restock items right now.</p>
            ) : (
              <ul>
                {(lowStockRestock.length > 0 ? lowStockRestock : suggestions).slice(0, PREVIEW_LIMIT).map((row, index) => {
                  if ("productName" in row || "ProductName" in row) {
                    const r = row as LowStockRestockSuggestion;
                    const id = r.productId ?? r.ProductId ?? String(index);
                    const name = r.productName ?? r.ProductName ?? "Product";
                    const qty = r.availableQty ?? r.AvailableQty ?? 0;
                    return (
                      <li key={id}>
                        <strong>
                          {name} · {qty} left
                        </strong>
                        <span className="muted">{r.sameLine ?? r.SameLine ?? "Low stock"}</span>
                      </li>
                    );
                  }
                  const s = row as OrderSuggestionLine;
                  const label = s.productLabel ?? s.ProductLabel ?? "Product";
                  const qty = s.suggestedOrderQty ?? s.SuggestedOrderQty ?? 0;
                  return (
                    <li key={`${label}-${index}`}>
                      <strong>
                        {label} · order {qty}
                      </strong>
                      <span className="muted">{s.reason ?? s.Reason ?? "Suggested reorder"}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ) : null}
      </div>

      {(layout.savings ?? true) || (layout.metrics ?? true) ? (
        <div className="overview-secondary">
          {(layout.savings ?? true) ? (
            <div className="kpi-strip" aria-label="Savings">
              <span className="kpi-chip">
                Waste avoided (30d) <strong>{overviewLoaded ? formatAud(wasteAvoided) : "—"}</strong>
              </span>
              <span className="kpi-chip">
                Units saved <strong>{overviewLoaded ? savedUnits : "—"}</strong>
              </span>
              <Link
                className="kpi-chip"
                href={HIDDEN_MANAGER_FEATURES.analytics ? "/alerts?filter=expiry#recent-alerts" : "/analytics?focus=catalog-expiring"}
              >
                Expiring stock →
              </Link>
            </div>
          ) : null}

          {(layout.metrics ?? true) ? (
            <div className="kpi-strip" aria-label="More metrics">
              <Link className="kpi-chip" href="/alerts?filter=low-stock#recent-alerts">
                Low stock <strong>{overviewLoaded ? unreadLowStock : "—"}</strong>
              </Link>
              <Link className="kpi-chip" href="/alerts?filter=slow-moving#recent-alerts">
                Slow movers <strong>{overviewLoaded ? unread : "—"}</strong>
              </Link>
              <Link className="kpi-chip" href="/alerts?filter=shelf#recent-alerts">
                Shelf vacancy <strong>{overviewLoaded ? unreadShelfVacancy : "—"}</strong>
              </Link>
              <Link className="kpi-chip" href="/inventory#pending-expiry">
                Pending expiry <strong>{overviewLoaded ? pendingExpiry : "—"}</strong>
              </Link>
              <Link className="kpi-chip" href="/products">
                Products →
              </Link>
              <Link className="kpi-chip" href="/inventory">
                Inventory →
              </Link>
            </div>
          ) : null}

          {customizeOpen ? <WindowsStartupPanel /> : null}
        </div>
      ) : null}
    </section>
  );
}
