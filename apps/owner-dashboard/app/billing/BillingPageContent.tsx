"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { PageHeader } from "../../components/layout/PageHeader";
import { apiFetch, getAccessToken } from "../../lib/api";

type StoreRow = { storeId?: string; StoreId?: string; name?: string; Name?: string };

type BillingStatus = {
  storeId?: string;
  StoreId?: string;
  storeName?: string;
  StoreName?: string;
  status?: string;
  Status?: string;
  isEntitled?: boolean;
  IsEntitled?: boolean;
  isBillingExempt?: boolean;
  IsBillingExempt?: boolean;
  currentPeriodEndUtc?: string;
  CurrentPeriodEndUtc?: string;
  priceAud?: number;
  PriceAud?: number;
};

function pick<T>(obj: Record<string, unknown>, camel: string, pascal: string): T | undefined {
  return (obj[camel] ?? obj[pascal]) as T | undefined;
}

function statusLabel(status: string) {
  switch (status.toLowerCase()) {
    case "active":
      return "Active";
    case "trialing":
      return "Trial";
    case "past_due":
    case "pastdue":
      return "Past due";
    case "canceled":
    case "cancelled":
      return "Canceled";
    case "incomplete":
      return "Incomplete";
    case "exempt":
      return "Exempt (no payment)";
    default:
      return "Inactive";
  }
}

export default function BillingPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [token, setToken] = useState<string | null>(null);
  const [stores, setStores] = useState<StoreRow[]>([]);
  const [storeId, setStoreId] = useState("");
  const [status, setStatus] = useState<BillingStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const t = getAccessToken();
    setToken(t);
    if (!t) router.replace("/login");
  }, [router]);

  useEffect(() => {
    const checkout = searchParams.get("checkout");
    if (checkout === "success") setMessage("Payment received. Activating your subscription…");
    if (checkout === "cancel") setMessage("Checkout was canceled. You can try again anytime.");
  }, [searchParams]);

  useEffect(() => {
    if (!token) return;
    void apiFetch("/api/stores").then(async (res) => {
      if (!res.ok) return;
      const json = (await res.json()) as StoreRow[];
      setStores(json);
      const fromQuery = searchParams.get("storeId") ?? "";
      const first = json[0]?.storeId ?? json[0]?.StoreId ?? "";
      const match = json.find((s) => (s.storeId ?? s.StoreId) === fromQuery);
      setStoreId(match ? fromQuery : first);
    });
  }, [token, searchParams]);

  const loadStatus = useCallback(async (id: string) => {
    if (!id) {
      setStatus(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch(`/api/billing/status?storeId=${encodeURIComponent(id)}`);
      if (!res.ok) {
        setMessage(`Could not load billing status (${res.status}).`);
        setStatus(null);
        return;
      }
      const body = (await res.json()) as BillingStatus;
      setStatus(body);
      const entitled = body.isEntitled ?? body.IsEntitled ?? false;
      if (entitled && searchParams.get("checkout") === "success") {
        setMessage("Subscription is active. You can use Manager for this store.");
      }
    } finally {
      setLoading(false);
    }
  }, [searchParams]);

  useEffect(() => {
    if (!token || !storeId) return;
    void loadStatus(storeId);
  }, [token, storeId, loadStatus]);

  useEffect(() => {
    if (!token || !storeId) return;
    if (searchParams.get("checkout") !== "success") return;
    const entitled = status?.isEntitled ?? status?.IsEntitled ?? false;
    if (entitled) return;

    const timer = window.setInterval(() => {
      void loadStatus(storeId);
    }, 2500);
    return () => window.clearInterval(timer);
  }, [token, storeId, searchParams, status, loadStatus]);

  async function startCheckout() {
    if (!storeId) return;
    setActionLoading(true);
    setMessage("");
    try {
      const successUrl = `${window.location.origin}/billing?checkout=success&storeId={STORE_ID}`;
      const cancelUrl = `${window.location.origin}/billing?checkout=cancel&storeId={STORE_ID}`;
      const res = await apiFetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ storeId, successUrl, cancelUrl }),
      });
      const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        setMessage(String(body.message ?? body.Message ?? `Checkout failed (${res.status}).`));
        return;
      }
      const url = String(body.checkoutUrl ?? body.CheckoutUrl ?? "");
      if (!url) {
        setMessage("Checkout URL missing.");
        return;
      }
      window.location.href = url;
    } finally {
      setActionLoading(false);
    }
  }

  async function openPortal() {
    if (!storeId) return;
    setActionLoading(true);
    setMessage("");
    try {
      const returnUrl = `${window.location.origin}/billing?storeId={STORE_ID}`;
      const res = await apiFetch("/api/billing/portal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ storeId, returnUrl }),
      });
      const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        setMessage(String(body.message ?? body.Message ?? `Could not open billing portal (${res.status}).`));
        return;
      }
      const url = String(body.portalUrl ?? body.PortalUrl ?? "");
      if (!url) {
        setMessage("Portal URL missing.");
        return;
      }
      window.location.href = url;
    } finally {
      setActionLoading(false);
    }
  }

  const entitled = status?.isEntitled ?? status?.IsEntitled ?? false;
  const rawStatus = String(
    pick<string>((status ?? {}) as Record<string, unknown>, "status", "Status") ?? "Inactive"
  );
  const isExempt =
    (status?.isBillingExempt ?? status?.IsBillingExempt ?? false) ||
    rawStatus.toLowerCase() === "exempt";
  const price = status?.priceAud ?? status?.PriceAud ?? 35;
  const periodEnd = status?.currentPeriodEndUtc ?? status?.CurrentPeriodEndUtc;
  const storeName =
    pick<string>((status ?? {}) as Record<string, unknown>, "storeName", "StoreName") ??
    stores.find((s) => (s.storeId ?? s.StoreId) === storeId)?.name ??
    stores.find((s) => (s.storeId ?? s.StoreId) === storeId)?.Name ??
    "Store";

  return (
    <div className="stack-lg">
      <PageHeader
        title="Billing"
        subtitle={
          isExempt
            ? "This account is excluded from the Manager payment plan for testing."
            : "NoWasteMart Manager is A$35 per store each month. Subscribe to unlock inventory, orders, and analytics for that store."
        }
        badge={isExempt ? "Exempt" : "Subscription"}
      />

      {stores.length === 0 ? (
        <p className="muted">
          Create a store first, then come back to subscribe.{" "}
          <a href="/store/setup">Set up store</a>
        </p>
      ) : (
        <>
          <label className="stack-sm" style={{ maxWidth: 360 }}>
            <span className="muted">Store</span>
            <select
              className="input"
              value={storeId}
              onChange={(e) => setStoreId(e.target.value)}
            >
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

          {loading ? (
            <p className="muted">Loading subscription…</p>
          ) : (
            <div className="stack-md" style={{ maxWidth: 520 }}>
              <p>
                <strong>{storeName}</strong>
                {" · "}
                {statusLabel(rawStatus)}
                {periodEnd
                  ? ` · renews ${new Date(periodEnd).toLocaleDateString()}`
                  : null}
              </p>

              {isExempt ? (
                <p className="muted">
                  No subscription required. You have full Manager access for this store.
                </p>
              ) : entitled ? (
                <p className="muted">
                  This store is active. Manage payment method or cancel anytime in the Stripe portal.
                </p>
              ) : (
                <p className="muted">
                  Subscribe for A${price}/month to unlock Manager for this store. Billing is per store.
                </p>
              )}

              <div className="row" style={{ gap: 12, flexWrap: "wrap" }}>
                {!entitled && !isExempt ? (
                  <button className="btn" type="button" disabled={actionLoading} onClick={() => void startCheckout()}>
                    {actionLoading ? "Starting…" : `Subscribe A$${price}/mo`}
                  </button>
                ) : null}
                {!isExempt ? (
                  <button
                    className="btn-secondary"
                    type="button"
                    disabled={actionLoading}
                    onClick={() => void openPortal()}
                  >
                    Manage billing
                  </button>
                ) : null}
                {entitled || isExempt ? (
                  <a className="btn-secondary" href="/">
                    Back to overview
                  </a>
                ) : null}
              </div>
            </div>
          )}
        </>
      )}

      {message ? <p className="muted">{message}</p> : null}
    </div>
  );
}