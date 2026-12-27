"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { PageHeader } from "../../components/layout/PageHeader";
import { SUPER_MANAGER_DESCRIPTION } from "../../lib/billing/plans";
import { apiFetch, getAccessToken } from "../../lib/api";

type StoreRow = { storeId?: string; StoreId?: string; name?: string; Name?: string };

type PlanOption = {
  plan?: string;
  Plan?: string;
  name?: string;
  Name?: string;
  priceAud?: number;
  PriceAud?: number;
  priceConfigured?: boolean;
  PriceConfigured?: boolean;
};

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
  plan?: string;
  Plan?: string;
  planName?: string;
  PlanName?: string;
  presencePriceAud?: number;
  PresencePriceAud?: number;
  managerPriceAud?: number;
  ManagerPriceAud?: number;
  superManagerPriceAud?: number;
  SuperManagerPriceAud?: number;
  availablePlans?: PlanOption[];
  AvailablePlans?: PlanOption[];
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

function planKey(option: PlanOption) {
  return (option.plan ?? option.Plan ?? "").toLowerCase();
}

export default function BillingPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [token, setToken] = useState<string | null>(() => getAccessToken());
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
    if (checkout === "success") setMessage("Payment received. Activating your subscriptionâ€¦");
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

  const loadStatus = useCallback(
    async (id: string) => {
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
          const name = body.planName ?? body.PlanName ?? "your plan";
          setMessage(`Subscription is active (${name}).`);
        }
      } finally {
        setLoading(false);
      }
    },
    [searchParams]
  );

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

  async function startCheckout(plan: "presence" | "manager" | "super_manager") {
    if (!storeId) return;
    setActionLoading(true);
    setMessage("");
    try {
      const successUrl = `${window.location.origin}/billing?checkout=success&storeId={STORE_ID}`;
      const cancelUrl = `${window.location.origin}/billing?checkout=cancel&storeId={STORE_ID}`;
      const res = await apiFetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ storeId, plan, successUrl, cancelUrl }),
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
  const currentPlan = String(status?.plan ?? status?.Plan ?? "None");
  const currentPlanName = String(status?.planName ?? status?.PlanName ?? "None");
  const presencePrice = status?.presencePriceAud ?? status?.PresencePriceAud ?? 15;
  const managerPrice = status?.managerPriceAud ?? status?.ManagerPriceAud ?? 35;
  const superManagerPrice = status?.superManagerPriceAud ?? status?.SuperManagerPriceAud ?? 99;
  const periodEnd = status?.currentPeriodEndUtc ?? status?.CurrentPeriodEndUtc;
  const storeName =
    pick<string>((status ?? {}) as Record<string, unknown>, "storeName", "StoreName") ??
    stores.find((s) => (s.storeId ?? s.StoreId) === storeId)?.name ??
    stores.find((s) => (s.storeId ?? s.StoreId) === storeId)?.Name ??
    "Store";
  const availablePlans = status?.availablePlans ?? status?.AvailablePlans ?? [];
  const presenceOption = availablePlans.find((p) => planKey(p) === "presence");
  const managerOption = availablePlans.find((p) => planKey(p) === "manager");
  const superOption = availablePlans.find(
    (p) => planKey(p) === "super_manager" || planKey(p) === "supermanager"
  );
  const presenceConfigured = presenceOption?.priceConfigured ?? presenceOption?.PriceConfigured ?? false;
  const managerConfigured = managerOption?.priceConfigured ?? managerOption?.PriceConfigured ?? true;
  const superConfigured = superOption?.priceConfigured ?? superOption?.PriceConfigured ?? false;
  const planLower = currentPlan.toLowerCase();
  const isPresence = planLower === "presence";
  const isSuperManager = planLower === "supermanager" || planLower === "super_manager";

  return (
    <section>
      <PageHeader
        title="Billing"
        subtitle={
          isExempt
            ? "This account is excluded from payment plans for testing."
            : "Presence, Full Manager, or Super Manager — change or cancel in Stripe."
        }
      />

      {stores.length === 0 ? (
        <div className="panel">
          <p className="muted" style={{ margin: 0 }}>
            Create a store first, then subscribe.{" "}
            <Link href="/store/setup" className="auth-link">
              Set up store
            </Link>
          </p>
        </div>
      ) : (
        <>
          <div className="toolbar">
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
            {!isExempt ? (
              <button className="btn-secondary" type="button" disabled={actionLoading} onClick={() => void openPortal()}>
                {isPresence ? "Upgrade / manage" : "Manage billing"}
              </button>
            ) : null}
            {entitled || isExempt ? (
              <Link className="btn-secondary" href="/">
                Overview
              </Link>
            ) : null}
          </div>

          {loading ? (
            <p className="muted">Loading subscriptionâ€¦</p>
          ) : (
            <>
              <div className="panel">
                <h3>Current plan</h3>
                <p style={{ margin: "0 0 6px" }}>
                  <strong>{storeName}</strong>
                  {" Â· "}
                  {statusLabel(rawStatus)}
                  {entitled || isExempt ? ` Â· ${currentPlanName}` : null}
                </p>
                {periodEnd ? (
                  <p className="muted" style={{ margin: 0, fontSize: 13 }}>
                    Renews {new Date(periodEnd).toLocaleDateString()}
                  </p>
                ) : null}
                {isExempt ? (
                  <p className="muted" style={{ marginTop: 8, marginBottom: 0, fontSize: 13 }}>
                    No subscription required. Full Manager access for this store.
                  </p>
                ) : entitled ? (
                  <p className="muted" style={{ marginTop: 8, marginBottom: 0, fontSize: 13 }}>
                    {isPresence
                      ? "Presence unlocks catalog, orders, and inquiries. Upgrade for analytics, promotions, and integrations."
                      : isSuperManager
                        ? SUPER_MANAGER_DESCRIPTION
                        : "Full Manager is active. Manage payment or change plan in the Stripe portal."}
                  </p>
                ) : (
                  <p className="muted" style={{ marginTop: 8, marginBottom: 0, fontSize: 13 }}>
                    Pick a plan below. Billing is per store.
                  </p>
                )}
              </div>

              {!entitled && !isExempt ? (
                <div className="ops-split">
                  <div className="panel">
                    <h3>Presence</h3>
                    <p style={{ fontSize: 20, fontWeight: 700, margin: "4px 0 8px" }}>
                      A${presencePrice}
                      <span className="muted" style={{ fontSize: 13, fontWeight: 400 }}>
                        /mo
                      </span>
                    </p>
                    <p className="muted" style={{ fontSize: 13, marginTop: 0 }}>
                      List in the customer app. Products, stock, orders, inquiries.
                    </p>
                    <button
                      className="btn"
                      type="button"
                      disabled={actionLoading || !presenceConfigured}
                      onClick={() => void startCheckout("presence")}
                    >
                      {actionLoading
                        ? "Starting…"
                        : presenceConfigured
                          ? `Subscribe A$${presencePrice}/mo`
                          : "Price not configured"}
                    </button>
                  </div>

                  <div className="panel">
                    <h3>Full Manager</h3>
                    <p style={{ fontSize: 20, fontWeight: 700, margin: "4px 0 8px" }}>
                      A${managerPrice}
                      <span className="muted" style={{ fontSize: 13, fontWeight: 400 }}>
                        /mo
                      </span>
                    </p>
                    <p className="muted" style={{ fontSize: 13, marginTop: 0 }}>
                      Everything in Presence, plus analytics, promotions, WooCommerce, and alerts.
                    </p>
                    <button
                      className="btn"
                      type="button"
                      disabled={actionLoading || !managerConfigured}
                      onClick={() => void startCheckout("manager")}
                    >
                      {actionLoading
                        ? "Starting…"
                        : managerConfigured
                          ? `Subscribe A$${managerPrice}/mo`
                          : "Price not configured"}
                    </button>
                  </div>

                  <div className="panel">
                    <h3>Super Manager</h3>
                    <p style={{ fontSize: 20, fontWeight: 700, margin: "4px 0 8px" }}>
                      A${superManagerPrice}
                      <span className="muted" style={{ fontSize: 13, fontWeight: 400 }}>
                        /mo
                      </span>
                    </p>
                    <p className="muted" style={{ fontSize: 13, marginTop: 0 }}>
                      {SUPER_MANAGER_DESCRIPTION}
                    </p>
                    <button
                      className="btn"
                      type="button"
                      disabled={actionLoading || !superConfigured}
                      onClick={() => void startCheckout("super_manager")}
                    >
                      {actionLoading
                        ? "Starting…"
                        : superConfigured
                          ? `Subscribe A$${superManagerPrice}/mo`
                          : "Price not configured"}
                    </button>
                  </div>
                </div>
              ) : null}
            </>
          )}
        </>
      )}

      {message ? <p className="muted">{message}</p> : null}
    </section>
  );
}
