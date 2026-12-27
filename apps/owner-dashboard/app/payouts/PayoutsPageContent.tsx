"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { PageHeader } from "../../components/layout/PageHeader";
import { StatusBanner } from "../../components/ui/StatusBanner";
import { apiFetch, getAccessToken } from "../../lib/api";

type StoreRow = { storeId?: string; StoreId?: string; name?: string; Name?: string };

type ConnectStatus = {
  storeId?: string;
  StoreId?: string;
  storeName?: string;
  StoreName?: string;
  stripeEnabled?: boolean;
  StripeEnabled?: boolean;
  hasConnectedAccount?: boolean;
  HasConnectedAccount?: boolean;
  detailsSubmitted?: boolean;
  DetailsSubmitted?: boolean;
  chargesEnabled?: boolean;
  ChargesEnabled?: boolean;
  payoutsEnabled?: boolean;
  PayoutsEnabled?: boolean;
  readyForOnlinePayouts?: boolean;
  ReadyForOnlinePayouts?: boolean;
  statusLabel?: string;
  StatusLabel?: string;
  statusDetail?: string;
  StatusDetail?: string;
  updatedAtUtc?: string;
  UpdatedAtUtc?: string;
};

function pick<T>(obj: Record<string, unknown>, camel: string, pascal: string): T | undefined {
  return (obj[camel] ?? obj[pascal]) as T | undefined;
}

export default function PayoutsPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [token, setToken] = useState<string | null>(() => getAccessToken());
  const [stores, setStores] = useState<StoreRow[]>([]);
  const [storeId, setStoreId] = useState("");
  const [status, setStatus] = useState<ConnectStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const t = getAccessToken();
    setToken(t);
    if (!t) router.replace("/login");
  }, [router]);

  const loadStatus = useCallback(async (id: string, refresh = false) => {
    if (!id) return;
    setLoading(true);
    setError("");
    try {
      const path = refresh
        ? `/api/stores/${id}/connect/refresh`
        : `/api/stores/${id}/connect/status`;
      const res = await apiFetch(path, refresh ? { method: "POST" } : undefined);
      const body = (await res.json().catch(() => ({}))) as ConnectStatus & { message?: string };
      if (!res.ok) {
        setError(body.message ?? `Could not load payout status (${res.status})`);
        setStatus(null);
        return;
      }
      setStatus(body);
    } catch {
      setError("Could not reach API.");
      setStatus(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!token) return;
    void apiFetch("/api/stores").then(async (res) => {
      if (!res.ok) return;
      const json = (await res.json()) as StoreRow[];
      setStores(json);
      const fromQuery = searchParams.get("storeId") ?? "";
      const first = json[0]?.storeId ?? json[0]?.StoreId ?? "";
      const chosen = fromQuery || first;
      if (chosen) setStoreId(chosen);
    });
  }, [token, searchParams]);

  useEffect(() => {
    if (!token || !storeId) return;
    const connect = searchParams.get("connect");
    const shouldRefresh = connect === "return" || connect === "refresh";
    void loadStatus(storeId, shouldRefresh);
    if (shouldRefresh) {
      setMessage(
        connect === "return"
          ? "Welcome back from Stripe — refreshing your payout status…"
          : "Your Stripe link expired — status refreshed. Tap Connect again if needed."
      );
    }
  }, [token, storeId, searchParams, loadStatus]);

  async function startOnboarding() {
    if (!storeId) return;
    setBusy(true);
    setError("");
    try {
      const returnUrl = `${window.location.origin}/payouts?storeId=${encodeURIComponent(storeId)}&connect=return`;
      const refreshUrl = `${window.location.origin}/payouts?storeId=${encodeURIComponent(storeId)}&connect=refresh`;
      const res = await apiFetch(`/api/stores/${storeId}/connect/onboard`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ returnUrl, refreshUrl }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        onboardingUrl?: string;
        OnboardingUrl?: string;
        message?: string;
      };
      if (!res.ok) {
        setError(body.message ?? `Could not start Stripe Connect (${res.status})`);
        return;
      }
      const url = body.onboardingUrl ?? body.OnboardingUrl;
      if (!url) {
        setError("Stripe did not return an onboarding link.");
        return;
      }
      window.location.href = url;
    } catch {
      setError("Could not start Stripe Connect.");
    } finally {
      setBusy(false);
    }
  }

  if (!token) {
    return (
      <section>
        <PageHeader title="Payouts" subtitle="Sign in to connect bank payouts." />
      </section>
    );
  }

  const label = status ? pick<string>(status as Record<string, unknown>, "statusLabel", "StatusLabel") ?? "—" : "—";
  const detail = status ? pick<string>(status as Record<string, unknown>, "statusDetail", "StatusDetail") : null;
  const ready = Boolean(
    status && pick<boolean>(status as Record<string, unknown>, "readyForOnlinePayouts", "ReadyForOnlinePayouts")
  );
  const stripeEnabled = Boolean(
    status && pick<boolean>(status as Record<string, unknown>, "stripeEnabled", "StripeEnabled")
  );

  return (
    <section>
      <PageHeader
        title="Payouts"
        subtitle="Connect Stripe so online customer payments are automatically sent to your shop."
      />

      <div className="toolbar" style={{ marginBottom: 12 }}>
        <select className="input" value={storeId} onChange={(e) => setStoreId(e.target.value)}>
          {stores.map((s) => {
            const id = s.storeId ?? s.StoreId ?? "";
            return (
              <option key={id} value={id}>
                {s.name ?? s.Name ?? "Store"}
              </option>
            );
          })}
        </select>
        <button
          type="button"
          className="btn-secondary"
          disabled={loading || !storeId}
          onClick={() => void loadStatus(storeId, true)}
        >
          Refresh status
        </button>
      </div>

      {message ? <StatusBanner tone="info">{message}</StatusBanner> : null}
      {error ? <StatusBanner tone="error">{error}</StatusBanner> : null}

      <div className="panel" style={{ maxWidth: 640 }}>
        <h2 style={{ marginTop: 0 }}>Stripe Connect</h2>
        {loading ? (
          <p className="muted">Loading…</p>
        ) : (
          <>
            <p style={{ fontSize: 18, fontWeight: 600, marginBottom: 6 }}>{label}</p>
            {detail ? <p className="muted">{detail}</p> : null}
            <ul className="muted" style={{ paddingLeft: 18, lineHeight: 1.6 }}>
              <li>Pay in store / COD — customer pays you directly (unchanged).</li>
              <li>
                Online card — when status is Ready, Stripe sends the shop share to your Stripe balance, then your bank.
              </li>
              <li>No Waste Mart keeps the existing platform fee on the order.</li>
            </ul>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 16 }}>
              <button
                type="button"
                className="btn"
                disabled={busy || !stripeEnabled || !storeId}
                onClick={() => void startOnboarding()}
              >
                {busy ? "Opening Stripe…" : ready ? "Update Stripe details" : "Connect with Stripe"}
              </button>
            </div>
            {!stripeEnabled ? (
              <p className="muted" style={{ marginTop: 12 }}>
                Platform Stripe is not enabled yet. Finish the Stripe Dashboard Connect setup, then return here.
              </p>
            ) : null}
          </>
        )}
      </div>
    </section>
  );
}