"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { apiFetch, getAccessToken } from "../../lib/api";
import { RequireFullManager } from "../../components/billing/RequireFullManager";
import { PageHeader } from "../../components/layout/PageHeader";

type StoreRow = { storeId?: string; StoreId?: string; name?: string; Name?: string };

type WooConnection = {
  storeId?: string;
  StoreId?: string;
  siteUrl?: string;
  SiteUrl?: string;
  isActive?: boolean;
  IsActive?: boolean;
  lastCatalogSyncUtc?: string;
  LastCatalogSyncUtc?: string;
  lastProductsSynced?: number;
  LastProductsSynced?: number;
  lastSyncError?: string;
  LastSyncError?: string;
  lastOrderSyncUtc?: string;
  LastOrderSyncUtc?: string;
  lastSalesImported?: number;
  LastSalesImported?: number;
  lastOrderSyncError?: string;
  LastOrderSyncError?: string;
  syncPausedUntilUtc?: string;
  SyncPausedUntilUtc?: string;
};

function fmtWhen(iso?: string) {
  if (!iso) return "Never";
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

export default function IntegrationsPage() {
  const [token, setToken] = useState<string | null>(() => getAccessToken());
  const [stores, setStores] = useState<StoreRow[]>([]);
  const [storeId, setStoreId] = useState("");
  const [connection, setConnection] = useState<WooConnection | null>(null);
  const [connectionLoading, setConnectionLoading] = useState(false);
  const [showConnectForm, setShowConnectForm] = useState(false);

  const [siteUrl, setSiteUrl] = useState("");
  const [consumerKey, setConsumerKey] = useState("");
  const [consumerSecret, setConsumerSecret] = useState("");
  const [expiryMetaKey, setExpiryMetaKey] = useState("expiry_date");
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(false);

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

  const loadConnection = useCallback(async (id: string) => {
    if (!id) {
      setConnection(null);
      setShowConnectForm(false);
      return;
    }

    setConnectionLoading(true);
    try {
      const res = await apiFetch(`/api/integrations/woocommerce/stores/${id}`);
      if (res.status === 404) {
        setConnection(null);
        setShowConnectForm(true);
        return;
      }

      if (!res.ok) {
        setConnection(null);
        setShowConnectForm(true);
        return;
      }

      const body = (await res.json()) as WooConnection;
      setConnection(body);
      setSiteUrl(body.siteUrl ?? body.SiteUrl ?? "");
      setShowConnectForm(false);
    } finally {
      setConnectionLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!token || !storeId) return;
    void loadConnection(storeId);
  }, [token, storeId, loadConnection]);

  const isConnected = connection !== null && (connection.isActive ?? connection.IsActive ?? true);
  const connectedSite = connection?.siteUrl ?? connection?.SiteUrl ?? "";
  const syncPausedUntilRaw = connection?.syncPausedUntilUtc ?? connection?.SyncPausedUntilUtc;
  const syncPausedUntil = syncPausedUntilRaw ? new Date(syncPausedUntilRaw) : null;
  const isSyncPaused = syncPausedUntil !== null && syncPausedUntil.getTime() > Date.now();

  async function connect() {
    setLoading(true);
    setStatus("");
    try {
      const res = await apiFetch("/api/integrations/woocommerce/connect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ storeId, siteUrl, consumerKey, consumerSecret, expiryMetaKey }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatus(`Connect failed (${res.status}): ${body?.title ?? body?.message ?? ""}`);
        return;
      }

      setConsumerKey("");
      setConsumerSecret("");
      setStatus("Connected to WooCommerce. Keys saved — you won't need to enter them again.");
      await loadConnection(storeId);
      setShowConnectForm(false);
    } finally {
      setLoading(false);
    }
  }

  async function syncOrders() {
    if (!storeId) return;
    setLoading(true);
    const startedAt = Date.now();
    setStatus("Starting order sync…");
    let runsInBackground = false;
    try {
      const res = await apiFetch(`/api/integrations/woocommerce/stores/${storeId}/sync-orders`, { method: "POST" });
      const body = await res.json().catch(() => ({}));

      if (res.status === 202) {
        runsInBackground = true;
        setStatus(body?.message ?? "Order sync started. Waiting for completion…");
        pollOrderSyncCompletion(startedAt);
        return;
      }

      if (!res.ok) {
        setStatus(`Order sync failed (${res.status}): ${body?.title ?? body?.message ?? "See API logs."}`);
        return;
      }

      const imported = body.salesImported ?? body.SalesImported ?? 0;
      const orders = body.ordersProcessed ?? body.OrdersProcessed ?? 0;
      const skipped = body.skippedLineItems ?? body.SkippedLineItems ?? 0;
      setStatus(`Order sync done: ${imported} sales from ${orders} orders (${skipped} lines skipped). Open Analytics → Load Insights.`);
      await loadConnection(storeId);
    } finally {
      if (!runsInBackground) setLoading(false);
    }
  }

  function pollOrderSyncCompletion(startedAtMs: number) {
    let checks = 0;
    const timer = setInterval(async () => {
      checks++;
      const res = await apiFetch(`/api/integrations/woocommerce/stores/${storeId}`);
      if (!res.ok) return;
      const body = await res.json();
      const last = body.lastOrderSyncUtc ?? body.LastOrderSyncUtc;
      const err = body.lastOrderSyncError ?? body.LastOrderSyncError;
      const imported = body.lastSalesImported ?? body.LastSalesImported ?? 0;
      if (last && new Date(last).getTime() >= startedAtMs - 5000) {
        clearInterval(timer);
        setLoading(false);
        setConnection(body as WooConnection);
        setStatus(
          err
            ? `Order sync finished with warnings: ${err}`
            : imported > 0
              ? `Imported ${imported} sales. Open Analytics and click Load Insights.`
              : "Order sync completed — no new completed orders found in WooCommerce (last 90 days)."
        );
        return;
      }
      if (checks >= 60) {
        clearInterval(timer);
        setLoading(false);
        setStatus("Order sync is still running. Refresh in a minute or check Analytics.");
      }
    }, 5000);
  }

  async function syncCatalog() {
    if (!storeId) return;
    setLoading(true);
    const startedAt = Date.now();
    setStatus("Starting sync…");
    let runsInBackground = false;
    try {
      const res = await apiFetch(`/api/integrations/woocommerce/stores/${storeId}/sync-catalog`, { method: "POST" });
      const body = await res.json().catch(() => ({}));

      if (res.status === 202) {
        runsInBackground = true;
        setStatus(body?.message ?? "Sync started in background (~5–10 min for large catalogs). Waiting for completion…");
        // Hide sticky previous failure while the new job runs.
        setConnection((prev) =>
          prev
            ? { ...prev, lastSyncError: undefined, LastSyncError: undefined }
            : prev
        );
        pollSyncCompletion(startedAt);
        return;
      }

      if (!res.ok) {
        setStatus(`Sync failed (${res.status}): ${body?.title ?? body?.message ?? "See API logs."}`);
        return;
      }

      const created = body.productsCreated ?? body.ProductsCreated ?? 0;
      const updated = body.productsUpdated ?? body.ProductsUpdated ?? 0;
      const inv = body.inventoryUpdated ?? body.InventoryUpdated ?? 0;
      const skipped = body.skipped ?? body.Skipped ?? 0;
      const inferred = body.salesInferredFromStock ?? body.SalesInferredFromStock ?? 0;
      const withStock = body.productsWithStock ?? body.ProductsWithStock ?? 0;
      setStatus(`Sync done: ${created} created, ${updated} updated, ${inv} inventory rows, ${skipped} skipped. ${withStock} products with non-zero stock.${inferred > 0 ? ` Inferred ${inferred} sale(s) from stock decreases.` : ""}`);
      await loadConnection(storeId);
    } finally {
      if (!runsInBackground) setLoading(false);
    }
  }

  function pollSyncCompletion(startedAtMs: number) {
    let checks = 0;
    const timer = setInterval(async () => {
      checks++;
      const res = await apiFetch(`/api/integrations/woocommerce/stores/${storeId}`);
      if (!res.ok) return;
      const body = await res.json();
      const last = body.lastCatalogSyncUtc ?? body.LastCatalogSyncUtc;
      const err = body.lastSyncError ?? body.LastSyncError;
      if (last && new Date(last).getTime() >= startedAtMs - 5000) {
        clearInterval(timer);
        setLoading(false);
        setConnection(body as WooConnection);
        setStatus(
          err
            ? `Sync finished with warnings: ${err}`
            : "Sync completed. Open Inventory to set expiry dates for products missing them in WordPress."
        );
        return;
      }
      if (checks >= 120) {
        clearInterval(timer);
        setLoading(false);
        setStatus("Sync is still running. Refresh this page in a few minutes or check Inventory.");
      }
    }, 5000);
  }

  async function testConnection() {
    if (!storeId) return;
    setLoading(true);
    setStatus("");
    try {
      const res = await apiFetch(`/api/integrations/woocommerce/stores/${storeId}/test`, { method: "POST" });
      const body = (await res.json()) as { success?: boolean; Success?: boolean; message?: string; Message?: string };
      const ok = body.success ?? body.Success;
      const msg = body.message ?? body.Message ?? "";
      setStatus(ok ? `Test OK: ${msg}` : `Test failed: ${msg}`);
    } finally {
      setLoading(false);
    }
  }

  if (!token) {
    return (
      <section>
        <PageHeader title="WooCommerce" subtitle="Sign in to connect a WordPress catalog." />
        <Link className="btn" href="/login">
          Go to Login
        </Link>
      </section>
    );
  }

  const selectedStore = stores.find((s) => (s.storeId ?? s.StoreId) === storeId);
  const storeLabel = selectedStore?.name ?? selectedStore?.Name ?? "Your store";

  return (
    <RequireFullManager feature="WooCommerce">
      <section>
        <PageHeader
          title="WooCommerce"
          subtitle="Connect once per store, then sync stock and orders."
        />

        {stores.length === 0 ? (
          <div className="panel">
            <p className="muted">You need a store before connecting WooCommerce.</p>
            <Link className="btn" href="/store/setup" style={{ marginTop: 12, display: "inline-block" }}>
              Set up your store
            </Link>
          </div>
        ) : (
          <>
            <div className="toolbar">
              {stores.length > 1 ? (
                <select className="input" value={storeId} onChange={(e) => setStoreId(e.target.value)}>
                  <option value="">Select your store</option>
                  {stores.map((s) => {
                    const id = s.storeId ?? s.StoreId ?? "";
                    return (
                      <option key={id} value={id}>
                        {s.name ?? s.Name ?? id}
                      </option>
                    );
                  })}
                </select>
              ) : (
                <span className="muted" style={{ fontSize: 13 }}>
                  Store: <strong>{storeLabel}</strong>
                </span>
              )}
              {isConnected && !showConnectForm ? (
                <>
                  <button className="btn-secondary" disabled={loading || !storeId} onClick={testConnection}>
                    Test
                  </button>
                  <button className="btn" disabled={loading || !storeId || isSyncPaused} onClick={syncCatalog}>
                    {loading ? "Syncing…" : "Sync stock"}
                  </button>
                  <button className="btn-secondary" disabled={loading || !storeId || isSyncPaused} onClick={syncOrders}>
                    Sync orders
                  </button>
                </>
              ) : null}
            </div>

            <div className="panel" style={{ display: "grid", gap: 10 }}>
              {connectionLoading ? (
                <p className="muted" style={{ margin: 0 }}>
                  Loading connection…
                </p>
              ) : isConnected ? (
                <div style={{ display: "grid", gap: 6 }}>
                  <p className="success" style={{ margin: 0 }}>
                    Connected to {connectedSite}
                  </p>
                  <p className="muted" style={{ margin: 0, fontSize: 13 }}>
                    Last stock sync: {fmtWhen(connection?.lastCatalogSyncUtc ?? connection?.LastCatalogSyncUtc)}
                    {(connection?.lastProductsSynced ?? connection?.LastProductsSynced ?? 0) > 0
                      ? ` · ${connection?.lastProductsSynced ?? connection?.LastProductsSynced} products`
                      : ""}
                  </p>
                  <p className="muted" style={{ margin: 0, fontSize: 13 }}>
                    Last order sync: {fmtWhen(connection?.lastOrderSyncUtc ?? connection?.LastOrderSyncUtc)}
                    {(connection?.lastSalesImported ?? connection?.LastSalesImported ?? 0) > 0
                      ? ` · ${connection?.lastSalesImported ?? connection?.LastSalesImported} sales imported`
                      : ""}
                  </p>
                  {(connection?.lastSyncError ?? connection?.LastSyncError) && !loading ? (
                    <p className="error" style={{ margin: 0, fontSize: 13 }}>
                      Stock sync note: {connection?.lastSyncError ?? connection?.LastSyncError}
                    </p>
                  ) : null}
                  {loading ? (
                    <p className="muted" style={{ margin: 0, fontSize: 13 }}>
                      Sync in progress — large catalogs can take 5–10 minutes. Previous errors clear when this run finishes.
                    </p>
                  ) : null}
                  {isSyncPaused && syncPausedUntil ? (
                    <p className="muted" style={{ margin: 0, fontSize: 13 }}>
                      Sync paused until <strong>{syncPausedUntil.toLocaleString()}</strong> while you update POS after restocking.
                    </p>
                  ) : null}
                </div>
              ) : null}

              {isConnected && !showConnectForm ? (
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ justifySelf: "start" }}
                  onClick={() => {
                    setShowConnectForm(true);
                    setConsumerKey("");
                    setConsumerSecret("");
                  }}
                >
                  Change WordPress credentials
                </button>
              ) : null}

              {showConnectForm ? (
                <>
                  {!isConnected ? (
                    <p className="muted" style={{ margin: 0, fontSize: 13 }}>
                      One-time setup: enter WooCommerce REST API keys. They stay on the server.
                    </p>
                  ) : (
                    <p className="muted" style={{ margin: 0, fontSize: 13 }}>
                      Re-enter the consumer key and secret to update your saved connection.
                    </p>
                  )}
                  <input className="input" placeholder="WooCommerce site URL" value={siteUrl} onChange={(e) => setSiteUrl(e.target.value)} />
                  <input className="input" placeholder="Consumer key (ck_...)" value={consumerKey} onChange={(e) => setConsumerKey(e.target.value)} />
                  <input
                    className="input"
                    placeholder="Consumer secret (cs_...)"
                    type="password"
                    value={consumerSecret}
                    onChange={(e) => setConsumerSecret(e.target.value)}
                  />
                  <input className="input" placeholder="Expiry meta key" value={expiryMetaKey} onChange={(e) => setExpiryMetaKey(e.target.value)} />
                  <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                    <button
                      className="btn"
                      disabled={loading || !storeId || !siteUrl || !consumerKey || !consumerSecret}
                      onClick={connect}
                    >
                      {isConnected ? "Update connection" : "Connect"}
                    </button>
                    {isConnected ? (
                      <button type="button" className="btn-secondary" disabled={loading} onClick={() => setShowConnectForm(false)}>
                        Cancel
                      </button>
                    ) : null}
                  </div>
                </>
              ) : null}

              {status ? <p className={status.includes("failed") || status.includes("Failed") ? "error" : "success"}>{status}</p> : null}

              <p className="muted" style={{ margin: 0, fontSize: 12 }}>
                Keys: WooCommerce → Settings → Advanced → REST API (Read/Write). Stock sync includes published, private, and draft products. Auto-syncs every 5 minutes; orders every 30.
              </p>
            </div>
          </>
        )}
      </section>
    </RequireFullManager>
  );
}
