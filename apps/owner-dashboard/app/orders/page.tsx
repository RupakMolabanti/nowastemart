"use client";

import { useEffect, useMemo, useState } from "react";
import { apiFetch, getAccessToken } from "../../lib/api";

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
};

function pick<T>(obj: Record<string, unknown>, camel: string, pascal: string): T | undefined {
  return (obj[camel] ?? obj[pascal]) as T | undefined;
}

const FULFILLMENT = ["Pickup", "Store delivery", "Courier"];
const PAYMENT = ["Pay in store", "COD", "Online"];
const STATUSES = ["Placed", "Processing", "ReadyForPickup", "OutForDelivery", "Delivered", "Cancelled", "Confirmed", "Returned"];

export default function OrdersPage() {
  const [token, setToken] = useState<string | null>(null);
  const [stores, setStores] = useState<AnyStore[]>([]);
  const [storeId, setStoreId] = useState("");
  const [filter, setFilter] = useState<"all" | "pickup" | "delivery">("all");
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [settings, setSettings] = useState<FulfillmentSettings | null>(null);
  const [status, setStatus] = useState("");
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
    void loadOrders();
    void loadSettings();
  }, [token, storeId, filter]);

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
    setStatus("");
    try {
      const params = new URLSearchParams({ storeId });
      if (filter === "pickup") params.set("fulfillmentType", "0");
      const res = await apiFetch(`/api/orders?${params}`);
      if (!res.ok) {
        setStatus(`Could not load orders (${res.status})`);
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
        setStatus(body?.message ?? body?.title ?? `Update failed (${res.status})`);
        return;
      }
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
        setStatus(body?.message ?? body?.title ?? `Payment update failed (${res.status})`);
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
      };
      const res = await apiFetch(`/api/stores/${storeId}/fulfillment`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        setStatus(`Could not save settings (${res.status})`);
        return;
      }
      setSettings((await res.json()) as FulfillmentSettings);
      setStatus("Fulfillment settings saved.");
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

  return (
    <section>
      <h1 className="page-title">Orders</h1>
      <p className="page-sub">
        Turn delivery on below so customers can order store or courier delivery. Manage open orders and payments here.
      </p>

      {!token ? <p className="muted">Sign in to manage orders.</p> : null}

      {token ? (
        <>
          <div className="toolbar" style={{ marginBottom: 16 }}>
            <label>
              Store{" "}
              <select value={storeId} onChange={(e) => setStoreId(e.target.value)}>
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
            <label>
              View{" "}
              <select value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)}>
                <option value="all">All open</option>
                <option value="pickup">Pickup only</option>
                <option value="delivery">Delivery only</option>
              </select>
            </label>
            <button type="button" className="btn secondary" onClick={() => void loadOrders()} disabled={loading}>
              Refresh
            </button>
          </div>

          {status ? <p className="muted">{status}</p> : null}

          {settings ? (
            <div className="card" style={{ marginBottom: 20, padding: 16 }}>
              <h2 style={{ margin: "0 0 6px", fontSize: 18 }}>Delivery &amp; pickup</h2>
              <p className="muted" style={{ margin: "0 0 12px", fontSize: 14 }}>
                Turn on delivery to let customers choose <strong>store delivery</strong> or{" "}
                <strong>courier delivery</strong>. Courier partner booking is not connected yet — customers can still place
                the order and you arrange the drop-off.
              </p>
              <form onSubmit={(e) => void saveSettings(e)} style={{ display: "grid", gap: 10, maxWidth: 520 }}>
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
                  <div
                    style={{
                      display: "grid",
                      gap: 10,
                      padding: 12,
                      borderRadius: 10,
                      background: "var(--bg-elevated)",
                      border: "1px solid var(--border)",
                      color: "var(--text)",
                    }}
                  >
                    <p className="muted" style={{ margin: 0, fontSize: 13 }}>
                      Customers will see both options: your team delivers, or courier (you arrange until partners are live).
                    </p>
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
                  </div>
                )}
                <button type="submit" className="btn" disabled={loading}>
                  Save delivery settings
                </button>
              </form>
            </div>
          ) : null}

          {loading && visibleOrders.length === 0 ? <p className="muted">Loading…</p> : null}

          {visibleOrders.length === 0 && !loading ? <p className="muted">No open orders.</p> : null}

          <div style={{ display: "grid", gap: 16 }}>
            {visibleOrders.map((order) => {
              const orderId = pick<string>(order as Record<string, unknown>, "orderId", "OrderId") ?? "";
              const ft = pick<number>(order as Record<string, unknown>, "fulfillmentType", "FulfillmentType") ?? 0;
              const pm = pick<number>(order as Record<string, unknown>, "paymentMethod", "PaymentMethod") ?? 0;
              const ps = pick<number>(order as Record<string, unknown>, "paymentStatus", "PaymentStatus") ?? 0;
              const st = pick<string>(order as Record<string, unknown>, "status", "Status") ?? "Placed";
              const items = pick<OrderItem[]>(order as Record<string, unknown>, "items", "Items") ?? [];
              const when = pick<string>(order as Record<string, unknown>, "plannedPickupAtUtc", "PlannedPickupAtUtc")
                ?? pick<string>(order as Record<string, unknown>, "deliveryEtaUtc", "DeliveryEtaUtc")
                ?? pick<string>(order as Record<string, unknown>, "placedAtUtc", "PlacedAtUtc");
              const paid = Boolean(pick(order as Record<string, unknown>, "payInStoreReceivedAtUtc", "PayInStoreReceivedAtUtc"));

              return (
                <article key={orderId} className="card" style={{ padding: 16 }}>
                  <header style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                    <div>
                      <strong>{FULFILLMENT[ft] ?? "Order"}</strong>
                      <span className="muted"> · {PAYMENT[pm] ?? "Payment"} · {st}</span>
                      <div className="muted" style={{ fontSize: 14 }}>
                        {pick<string>(order as Record<string, unknown>, "customerFullName", "CustomerFullName")}{" "}
                        {pick<string>(order as Record<string, unknown>, "customerPhone", "CustomerPhone")}
                      </div>
                      <div className="muted" style={{ fontSize: 14 }}>
                        {when ? new Date(when).toLocaleString() : "—"} · $
                        {pick<number>(order as Record<string, unknown>, "totalAmount", "TotalAmount")?.toFixed(2)}
                        {(() => {
                          const fee = pick<number>(order as Record<string, unknown>, "platformFeeAmount", "PlatformFeeAmount");
                          return fee && fee > 0 ? ` (incl. $${fee.toFixed(2)} service fee)` : "";
                        })()}
                      </div>
                    </div>
                  </header>
                  <ul style={{ margin: "12px 0", paddingLeft: 18 }}>
                    {items.map((item, idx) => (
                      <li key={idx}>
                        {pick(item as Record<string, unknown>, "productName", "ProductName")} ×{" "}
                        {pick(item as Record<string, unknown>, "quantity", "Quantity")}
                      </li>
                    ))}
                  </ul>
                  {pick<string>(order as Record<string, unknown>, "customerNotes", "CustomerNotes") ? (
                    <p className="muted">Note: {pick<string>(order as Record<string, unknown>, "customerNotes", "CustomerNotes")}</p>
                  ) : null}

                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
                    {ft === 0 ? (
                      <>
                        <button type="button" className="btn secondary" onClick={() => void updateStatus(orderId, "ReadyForPickup")}>Ready</button>
                        <button type="button" className="btn secondary" onClick={() => void updateStatus(orderId, "Delivered")}>Picked up</button>
                        {!paid && pm === 0 ? (
                          <button type="button" className="btn" onClick={() => void markPaid(orderId)}>Payment received</button>
                        ) : null}
                      </>
                    ) : (
                      <>
                        <button type="button" className="btn secondary" onClick={() => void updateStatus(orderId, "Confirmed")}>Confirm</button>
                        <button type="button" className="btn secondary" onClick={() => void updateStatus(orderId, "Processing")}>Preparing</button>
                        <button type="button" className="btn secondary" onClick={() => void updateStatus(orderId, "OutForDelivery")}>Out for delivery</button>
                        <button type="button" className="btn secondary" onClick={() => void updateStatus(orderId, "Delivered")}>Delivered</button>
                        {ps === 1 ? (
                          <button type="button" className="btn" onClick={() => void markPaid(orderId)}>Mark paid (online)</button>
                        ) : null}
                      </>
                    )}
                    <button type="button" className="btn secondary" onClick={() => void updateStatus(orderId, "Cancelled")}>Cancel</button>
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
