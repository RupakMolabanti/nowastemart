"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { apiFetch, getAccessToken } from "../../lib/api";
import { PageHeader } from "../../components/layout/PageHeader";
import { EmptyState } from "../../components/ui/EmptyState";
import { StatusBanner } from "../../components/ui/StatusBanner";

type AnyStore = { storeId?: string; StoreId?: string; name?: string; Name?: string };

type OrderItem = {
  productName?: string;
  ProductName?: string;
  quantity?: number;
  Quantity?: number;
};

type OrderRow = {
  orderId?: string;
  OrderId?: string;
  fulfillmentType?: number;
  FulfillmentType?: number;
  paymentMethod?: number;
  PaymentMethod?: number;
  paymentStatus?: number;
  PaymentStatus?: number;
  status?: string;
  Status?: string;
  totalAmount?: number;
  TotalAmount?: number;
  placedAtUtc?: string;
  PlacedAtUtc?: string;
  plannedPickupAtUtc?: string;
  PlannedPickupAtUtc?: string;
  deliveryEtaUtc?: string;
  DeliveryEtaUtc?: string;
  customerFullName?: string;
  CustomerFullName?: string;
  customerEmail?: string;
  CustomerEmail?: string;
  customerPhone?: string;
  CustomerPhone?: string;
  customerNotes?: string;
  CustomerNotes?: string;
  payInStoreReceivedAtUtc?: string;
  PayInStoreReceivedAtUtc?: string;
  items?: OrderItem[];
  Items?: OrderItem[];
};

type FulfillmentSettings = {
  pickupEnabled?: boolean;
  PickupEnabled?: boolean;
  storeDeliveryEnabled?: boolean;
  StoreDeliveryEnabled?: boolean;
  thirdPartyDeliveryEnabled?: boolean;
  ThirdPartyDeliveryEnabled?: boolean;
  deliveryRadiusKm?: number;
  DeliveryRadiusKm?: number;
  storeDeliveryFee?: number;
  StoreDeliveryFee?: number;
  storeDeliveryMinOrder?: number;
  StoreDeliveryMinOrder?: number;
  storeDeliveryEtaHours?: number;
  StoreDeliveryEtaHours?: number;
  thirdPartyDeliveryEtaHours?: number;
  ThirdPartyDeliveryEtaHours?: number;
  allowCashOnDelivery?: boolean;
  AllowCashOnDelivery?: boolean;
  minExpiryBufferHoursForDelivery?: number;
  MinExpiryBufferHoursForDelivery?: number;
  storeDeliveryDescription?: string;
  StoreDeliveryDescription?: string;
};

function pick<T>(obj: Record<string, unknown>, camel: string, pascal: string): T | undefined {
  return (obj[camel] ?? obj[pascal]) as T | undefined;
}

const FULFILLMENT = ["Pickup", "Store delivery", "Courier"];
const PAYMENT = ["Pay in store", "COD", "Online"];
const STATUSES = ["Placed", "Processing", "ReadyForPickup", "OutForDelivery", "Delivered", "Cancelled", "Confirmed", "Returned", "Unavailable"];

const DELIVERY_PREF = ["Hand to me", "Leave at door", "Ring doorbell", "Call on arrival", "Custom"];

export default function OrdersPage() {
  const [token, setToken] = useState<string | null>(null);
  const [stores, setStores] = useState<AnyStore[]>([]);
  const [storeId, setStoreId] = useState("");
  const [filter, setFilter] = useState<"all" | "pickup" | "delivery">("all");
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [settings, setSettings] = useState<FulfillmentSettings | null>(null);
  const [status, setStatus] = useState("");
  const [statusTone, setStatusTone] = useState<"success" | "error" | "info">("info");
  const [loading, setLoading] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);

  useEffect(() => {
    setToken(getAccessToken());
  }, []);

  useEffect(() => {
    if (!token) return;
    void loadStores();
  }, [token]);

  useEffect(() => {
    if (!token || !storeId) return;
    void loadOrders();
    void loadSettings();
  }, [token, storeId, filter]);

  useEffect(() => {
    setSelectedIds([]);
  }, [storeId, filter]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setSelectedIds([]);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function report(message: string, tone: "success" | "error" | "info" = "info") {
    setStatus(message);
    setStatusTone(tone);
  }

  async function loadStores() {
    const res = await apiFetch("/api/stores");
    if (!res.ok) return;
    const json = (await res.json()) as AnyStore[];
    setStores(json);
    const first = json[0];
    const id = pick<string>(first as Record<string, unknown>, "storeId", "StoreId") ?? "";
    if (id) setStoreId(id);
  }

  async function loadOrders() {
    setLoading(true);
    report("");
    try {
      const params = new URLSearchParams({ storeId });
      if (filter === "pickup") params.set("fulfillmentType", "0");
      const res = await apiFetch(`/api/orders?${params}`);
      if (!res.ok) {
        report(`Could not load orders (${res.status})`, "error");
        return;
      }
      setOrders((await res.json()) as OrderRow[]);
    } finally {
      setLoading(false);
    }
  }

  async function loadSettings() {
    const res = await apiFetch(`/api/stores/${storeId}/fulfillment`);
    if (res.ok) setSettings((await res.json()) as FulfillmentSettings);
  }

  async function updateStatus(orderId: string, nextStatus: string) {
    setLoading(true);
    try {
      const res = await apiFetch(`/api/orders/${orderId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        report(body?.message ?? body?.title ?? `Update failed (${res.status})`, "error");
        return;
      }
      await loadOrders();
    } finally {
      setLoading(false);
    }
  }

  async function markUnavailable(orderId: string) {
    const reason = window.prompt(
      "Cancel / not available — customer gets store credit for this shop.\nOptional reason for your records:",
      ""
    );
    if (reason === null) return;
    setLoading(true);
    try {
      const res = await apiFetch(`/api/orders/${orderId}/unavailable`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: reason.trim() || null }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        report(body?.message ?? body?.title ?? `Could not mark unavailable (${res.status})`, "error");
        return;
      }
      report("Order marked unavailable — store credit added to the customer wallet for this store.", "success");
      await loadOrders();
    } finally {
      setLoading(false);
    }
  }

  async function markPaid(orderId: string) {
    setLoading(true);
    try {
      const res = await apiFetch(`/api/orders/${orderId}/payment`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ received: true }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        report(body?.message ?? body?.title ?? `Payment update failed (${res.status})`, "error");
        return;
      }
      await loadOrders();
    } finally {
      setLoading(false);
    }
  }

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!settings) return;
    setLoading(true);
    try {
      const offerDelivery =
        Boolean(pick(settings as Record<string, unknown>, "storeDeliveryEnabled", "StoreDeliveryEnabled")) ||
        Boolean(pick(settings as Record<string, unknown>, "thirdPartyDeliveryEnabled", "ThirdPartyDeliveryEnabled"));
      const body = {
        pickupEnabled: pick(settings as Record<string, unknown>, "pickupEnabled", "PickupEnabled") ?? true,
        storeDeliveryEnabled: offerDelivery,
        thirdPartyDeliveryEnabled: offerDelivery,
        deliveryRadiusKm: pick(settings as Record<string, unknown>, "deliveryRadiusKm", "DeliveryRadiusKm") ?? 8,
        storeDeliveryFee: pick(settings as Record<string, unknown>, "storeDeliveryFee", "StoreDeliveryFee") ?? 0,
        storeDeliveryMinOrder: pick(settings as Record<string, unknown>, "storeDeliveryMinOrder", "StoreDeliveryMinOrder") ?? 0,
        storeDeliveryEtaHours: pick(settings as Record<string, unknown>, "storeDeliveryEtaHours", "StoreDeliveryEtaHours") ?? 2,
        thirdPartyDeliveryEtaHours: pick(settings as Record<string, unknown>, "thirdPartyDeliveryEtaHours", "ThirdPartyDeliveryEtaHours") ?? 1,
        allowCashOnDelivery: pick(settings as Record<string, unknown>, "allowCashOnDelivery", "AllowCashOnDelivery") ?? true,
        minExpiryBufferHoursForDelivery: pick(settings as Record<string, unknown>, "minExpiryBufferHoursForDelivery", "MinExpiryBufferHoursForDelivery") ?? 24,
        storeDeliveryDescription:
          pick<string>(settings as Record<string, unknown>, "storeDeliveryDescription", "StoreDeliveryDescription") ?? null,
      };
      const res = await apiFetch(`/api/stores/${storeId}/fulfillment`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        report(`Could not save settings (${res.status})`, "error");
        return;
      }
      setSettings((await res.json()) as FulfillmentSettings);
      report("Fulfillment settings saved.", "success");
    } finally {
      setLoading(false);
    }
  }

  const deliveryOrders = useMemo(
    () => orders.filter((o) => (pick<number>(o as Record<string, unknown>, "fulfillmentType", "FulfillmentType") ?? 0) !== 0),
    [orders]
  );

  const pickupOrders = useMemo(
    () => orders.filter((o) => (pick<number>(o as Record<string, unknown>, "fulfillmentType", "FulfillmentType") ?? 0) === 0),
    [orders]
  );

  const visibleOrders = filter === "pickup" ? pickupOrders : filter === "delivery" ? deliveryOrders : orders;

  const visibleIds = useMemo(
    () =>
      visibleOrders
        .map((o) => pick<string>(o as Record<string, unknown>, "orderId", "OrderId") ?? "")
        .filter(Boolean),
    [visibleOrders]
  );
  const allVisibleSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));
  const someVisibleSelected = visibleIds.some((id) => selectedIds.includes(id));

  const selectedOrders = useMemo(
    () =>
      visibleOrders.filter((o) => {
        const id = pick<string>(o as Record<string, unknown>, "orderId", "OrderId") ?? "";
        return selectedIds.includes(id);
      }),
    [visibleOrders, selectedIds]
  );

  const pickupSelected = selectedOrders.filter(
    (o) => (pick<number>(o as Record<string, unknown>, "fulfillmentType", "FulfillmentType") ?? 0) === 0
  );
  const deliverySelected = selectedOrders.filter(
    (o) => (pick<number>(o as Record<string, unknown>, "fulfillmentType", "FulfillmentType") ?? 0) !== 0
  );

  function toggleSelectAllVisible() {
    if (allVisibleSelected) {
      setSelectedIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  }

  function toggleSelectOne(id: string) {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function bulkUpdateStatus(nextStatus: string, eligible: OrderRow[]) {
    if (eligible.length === 0) {
      report("No eligible orders for that action.", "info");
      return;
    }
    setBulkBusy(true);
    let ok = 0;
    let fail = 0;
    for (const order of eligible) {
      const orderId = pick<string>(order as Record<string, unknown>, "orderId", "OrderId") ?? "";
      if (!orderId) {
        fail += 1;
        continue;
      }
      const res = await apiFetch(`/api/orders/${orderId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (res.ok) ok += 1;
      else fail += 1;
    }
    await loadOrders();
    setSelectedIds([]);
    setBulkBusy(false);
    const skipped = selectedOrders.length - eligible.length;
    if (fail === 0) {
      report(
        `Updated ${ok} order${ok === 1 ? "" : "s"}${skipped ? ` (${skipped} skipped)` : ""}.`,
        "success"
      );
    } else {
      report(`Updated ${ok}, failed ${fail}${skipped ? `, skipped ${skipped}` : ""}.`, "error");
    }
  }

  return (
    <section>
      <PageHeader
        title="Orders"
        subtitle="Open orders, payments, and delivery settings."
        actions={
          settings ? (
            <button type="button" className="btn-secondary" onClick={() => setShowSettings((v) => !v)}>
              {showSettings ? "Hide settings" : "Delivery settings"}
            </button>
          ) : null
        }
      />

      {!token ? (
        <EmptyState
          title="Sign in required"
          hint="Sign in to manage open orders and delivery settings."
          actions={
            <Link className="btn" href="/login">
              Go to Login
            </Link>
          }
        />
      ) : null}

      {token ? (
        <>
          <div className="toolbar">
            <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13 }}>
              <input
                type="checkbox"
                checked={allVisibleSelected}
                ref={(el) => {
                  if (el) el.indeterminate = someVisibleSelected && !allVisibleSelected;
                }}
                onChange={toggleSelectAllVisible}
                disabled={visibleIds.length === 0}
                aria-label="Select all visible orders"
              />
              Select all
            </label>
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
            <select className="input" value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)}>
              <option value="all">All open</option>
              <option value="pickup">Pickup only</option>
              <option value="delivery">Delivery only</option>
            </select>
            <button type="button" className="btn-secondary" onClick={() => void loadOrders()} disabled={loading}>
              Refresh
            </button>
            <span className="muted" style={{ marginLeft: "auto", fontSize: 12 }}>
              {visibleOrders.length} order{visibleOrders.length === 1 ? "" : "s"}
            </span>
          </div>

          {status ? <StatusBanner tone={statusTone}>{status}</StatusBanner> : null}

          {selectedIds.length > 0 ? (
            <div className="bulk-bar">
              <span className="bulk-bar-count">{selectedIds.length} selected</span>
              {pickupSelected.length > 0 ? (
                <>
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={bulkBusy}
                    onClick={() => void bulkUpdateStatus("ReadyForPickup", pickupSelected)}
                  >
                    Ready ({pickupSelected.length})
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={bulkBusy}
                    onClick={() => void bulkUpdateStatus("Delivered", pickupSelected)}
                  >
                    Picked up ({pickupSelected.length})
                  </button>
                </>
              ) : null}
              {deliverySelected.length > 0 ? (
                <>
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={bulkBusy}
                    onClick={() => void bulkUpdateStatus("Confirmed", deliverySelected)}
                  >
                    Confirm ({deliverySelected.length})
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={bulkBusy}
                    onClick={() => void bulkUpdateStatus("OutForDelivery", deliverySelected)}
                  >
                    Out for delivery ({deliverySelected.length})
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={bulkBusy}
                    onClick={() => void bulkUpdateStatus("Delivered", deliverySelected)}
                  >
                    Delivered ({deliverySelected.length})
                  </button>
                </>
              ) : null}
              <button
                type="button"
                className="btn-secondary"
                disabled={bulkBusy}
                onClick={() => void bulkUpdateStatus("Cancelled", selectedOrders)}
              >
                Cancel
              </button>
              <button type="button" className="btn-secondary" disabled={bulkBusy} onClick={() => setSelectedIds([])}>
                Clear
              </button>
            </div>
          ) : null}

          {settings && showSettings ? (
            <div className="panel" style={{ marginBottom: 12 }}>
              <h3>Delivery &amp; pickup</h3>
              <p className="muted" style={{ margin: "0 0 10px", fontSize: 13 }}>
                Offer store or courier delivery. Courier booking is not connected yet — you arrange drop-off.
              </p>
              <form onSubmit={(e) => void saveSettings(e)} style={{ display: "grid", gap: 8, maxWidth: 520 }}>
                <label>
                  <input
                    type="checkbox"
                    checked={Boolean(pick(settings as Record<string, unknown>, "pickupEnabled", "PickupEnabled"))}
                    onChange={(e) => setSettings({ ...settings, pickupEnabled: e.target.checked })}
                  />{" "}
                  Allow collect in store (pickup)
                </label>
                <label style={{ fontWeight: 600 }}>
                  <input
                    type="checkbox"
                    checked={
                      Boolean(pick(settings as Record<string, unknown>, "storeDeliveryEnabled", "StoreDeliveryEnabled")) ||
                      Boolean(pick(settings as Record<string, unknown>, "thirdPartyDeliveryEnabled", "ThirdPartyDeliveryEnabled"))
                    }
                    onChange={(e) => {
                      const on = e.target.checked;
                      setSettings({
                        ...settings,
                        storeDeliveryEnabled: on,
                        thirdPartyDeliveryEnabled: on,
                      });
                    }}
                  />{" "}
                  Offer delivery to customers
                </label>
                {(Boolean(pick(settings as Record<string, unknown>, "storeDeliveryEnabled", "StoreDeliveryEnabled")) ||
                  Boolean(pick(settings as Record<string, unknown>, "thirdPartyDeliveryEnabled", "ThirdPartyDeliveryEnabled"))) && (
                  <div className="ops-inset">
                    <label>
                      Delivery fee (A$)
                      <input
                        className="input"
                        type="number"
                        min={0}
                        step={0.5}
                        value={pick(settings as Record<string, unknown>, "storeDeliveryFee", "StoreDeliveryFee") ?? 0}
                        onChange={(e) => setSettings({ ...settings, storeDeliveryFee: Number(e.target.value) })}
                      />
                    </label>
                    <label>
                      Minimum order for store delivery (A$)
                      <input
                        className="input"
                        type="number"
                        min={0}
                        step={1}
                        value={pick(settings as Record<string, unknown>, "storeDeliveryMinOrder", "StoreDeliveryMinOrder") ?? 0}
                        onChange={(e) => setSettings({ ...settings, storeDeliveryMinOrder: Number(e.target.value) })}
                      />
                    </label>
                    <label>
                      Delivery radius (km)
                      <input
                        className="input"
                        type="number"
                        min={1}
                        step={0.5}
                        value={pick(settings as Record<string, unknown>, "deliveryRadiusKm", "DeliveryRadiusKm") ?? 8}
                        onChange={(e) => setSettings({ ...settings, deliveryRadiusKm: Number(e.target.value) })}
                      />
                    </label>
                    <label>
                      Typical store delivery time (hours)
                      <input
                        className="input"
                        type="number"
                        min={1}
                        value={pick(settings as Record<string, unknown>, "storeDeliveryEtaHours", "StoreDeliveryEtaHours") ?? 2}
                        onChange={(e) => setSettings({ ...settings, storeDeliveryEtaHours: Number(e.target.value) })}
                      />
                    </label>
                    <label>
                      Typical courier delivery time (hours)
                      <input
                        className="input"
                        type="number"
                        min={1}
                        value={
                          pick(settings as Record<string, unknown>, "thirdPartyDeliveryEtaHours", "ThirdPartyDeliveryEtaHours") ?? 1
                        }
                        onChange={(e) => setSettings({ ...settings, thirdPartyDeliveryEtaHours: Number(e.target.value) })}
                      />
                    </label>
                    <label>
                      Min hours before product expiry for delivery
                      <input
                        className="input"
                        type="number"
                        min={0}
                        value={
                          pick(
                            settings as Record<string, unknown>,
                            "minExpiryBufferHoursForDelivery",
                            "MinExpiryBufferHoursForDelivery"
                          ) ?? 24
                        }
                        onChange={(e) =>
                          setSettings({ ...settings, minExpiryBufferHoursForDelivery: Number(e.target.value) })
                        }
                      />
                    </label>
                    <label>
                      <input
                        type="checkbox"
                        checked={Boolean(pick(settings as Record<string, unknown>, "allowCashOnDelivery", "AllowCashOnDelivery"))}
                        onChange={(e) => setSettings({ ...settings, allowCashOnDelivery: e.target.checked })}
                      />{" "}
                      Allow cash on delivery
                    </label>
                    <label style={{ gridColumn: "1 / -1" }}>
                      Delivery description (shown to customers)
                      <textarea
                        className="input"
                        rows={4}
                        value={
                          pick<string>(settings as Record<string, unknown>, "storeDeliveryDescription", "StoreDeliveryDescription") ??
                          ""
                        }
                        onChange={(e) => setSettings({ ...settings, storeDeliveryDescription: e.target.value })}
                        placeholder="e.g. We deliver within 5 km, Tue–Sat 9am–6pm. Short-dated items only while stock lasts."
                      />
                    </label>
                  </div>
                )}
                <button type="submit" className="btn" disabled={loading}>
                  Save delivery settings
                </button>
              </form>
            </div>
          ) : null}

          {loading && visibleOrders.length === 0 ? <p className="muted">Loading…</p> : null}
          {visibleOrders.length === 0 && !loading ? (
            <EmptyState
              title="No open orders"
              hint={
                filter === "all"
                  ? "New customer orders will show up here."
                  : "Nothing matches this filter. Try All open."
              }
            />
          ) : null}

          <div className="ops-list">
            {visibleOrders.map((order) => {
              const orderId = pick<string>(order as Record<string, unknown>, "orderId", "OrderId") ?? "";
              const ft = pick<number>(order as Record<string, unknown>, "fulfillmentType", "FulfillmentType") ?? 0;
              const pm = pick<number>(order as Record<string, unknown>, "paymentMethod", "PaymentMethod") ?? 0;
              const ps = pick<number>(order as Record<string, unknown>, "paymentStatus", "PaymentStatus") ?? 0;
              const st = pick<string>(order as Record<string, unknown>, "status", "Status") ?? "Placed";
              const items = pick<OrderItem[]>(order as Record<string, unknown>, "items", "Items") ?? [];
              const when =
                pick<string>(order as Record<string, unknown>, "plannedPickupAtUtc", "PlannedPickupAtUtc") ??
                pick<string>(order as Record<string, unknown>, "deliveryEtaUtc", "DeliveryEtaUtc") ??
                pick<string>(order as Record<string, unknown>, "placedAtUtc", "PlacedAtUtc");
              const paid = Boolean(pick(order as Record<string, unknown>, "payInStoreReceivedAtUtc", "PayInStoreReceivedAtUtc"));
              const fee = pick<number>(order as Record<string, unknown>, "platformFeeAmount", "PlatformFeeAmount");
              const checked = selectedIds.includes(orderId);

              return (
                <article key={orderId} className="ops-row">
                  <div className="ops-row-main">
                    <div className="ops-row-check">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSelectOne(orderId)}
                        aria-label={`Select order ${orderId}`}
                      />
                      <div>
                      <strong>
                        {FULFILLMENT[ft] ?? "Order"} · {st}
                      </strong>
                      <span className="muted"> · {PAYMENT[pm] ?? "Payment"}</span>
                      <div className="muted" style={{ fontSize: 13 }}>
                        {pick<string>(order as Record<string, unknown>, "customerFullName", "CustomerFullName")}{" "}
                        {pick<string>(order as Record<string, unknown>, "customerPhone", "CustomerPhone")}
                      </div>
                      <div className="muted" style={{ fontSize: 12 }}>
                        {when ? new Date(when).toLocaleString() : "—"} · $
                        {pick<number>(order as Record<string, unknown>, "totalAmount", "TotalAmount")?.toFixed(2)}
                        {fee && fee > 0 ? ` (incl. $${fee.toFixed(2)} fee)` : ""}
                      </div>
                      <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                        {items
                          .map(
                            (item) =>
                              `${pick(item as Record<string, unknown>, "productName", "ProductName")} × ${pick(
                                item as Record<string, unknown>,
                                "quantity",
                                "Quantity"
                              )}`
                          )
                          .join(" · ")}
                      </div>
                      {pick<string>(order as Record<string, unknown>, "customerNotes", "CustomerNotes") ? (
                        <p className="muted" style={{ margin: "4px 0 0", fontSize: 12 }}>
                          Note: {pick<string>(order as Record<string, unknown>, "customerNotes", "CustomerNotes")}
                        </p>
                      ) : null}
                      {(() => {
                        const pref = pick<number>(order as Record<string, unknown>, "deliveryPreference", "DeliveryPreference");
                        const prefNote = pick<string>(order as Record<string, unknown>, "deliveryPreferenceNote", "DeliveryPreferenceNote");
                        if (pref == null) return null;
                        const label = DELIVERY_PREF[pref] ?? "Delivery";
                        return (
                          <p className="muted" style={{ margin: "4px 0 0", fontSize: 12 }}>
                            Delivery: {label}
                            {prefNote ? ` — ${prefNote}` : ""}
                          </p>
                        );
                      })()}
                      </div>
                    </div>
                    <div className="ops-row-actions">
                      {ft === 0 ? (
                        <>
                          <button type="button" className="btn-secondary" onClick={() => void updateStatus(orderId, "ReadyForPickup")}>
                            Ready
                          </button>
                          <button type="button" className="btn-secondary" onClick={() => void updateStatus(orderId, "Delivered")}>
                            Picked up
                          </button>
                          {!paid && pm === 0 ? (
                            <button type="button" className="btn" onClick={() => void markPaid(orderId)}>
                              Payment received
                            </button>
                          ) : null}
                        </>
                      ) : (
                        <>
                          <button type="button" className="btn-secondary" onClick={() => void updateStatus(orderId, "Confirmed")}>
                            Confirm
                          </button>
                          <button type="button" className="btn-secondary" onClick={() => void updateStatus(orderId, "Processing")}>
                            Preparing
                          </button>
                          <button type="button" className="btn-secondary" onClick={() => void updateStatus(orderId, "OutForDelivery")}>
                            Out for delivery
                          </button>
                          <button type="button" className="btn-secondary" onClick={() => void updateStatus(orderId, "Delivered")}>
                            Delivered
                          </button>
                          {ps === 1 ? (
                            <button type="button" className="btn" onClick={() => void markPaid(orderId)}>
                              Mark paid
                            </button>
                          ) : null}
                        </>
                      )}
                      <button type="button" className="btn-secondary" onClick={() => void markUnavailable(orderId)}>
                        Cancel / NA (store credit)
                      </button>
                      <button type="button" className="btn-secondary" onClick={() => void updateStatus(orderId, "Cancelled")}>
                        Cancel (no credit)
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      ) : null}
    </section>
  );
}
