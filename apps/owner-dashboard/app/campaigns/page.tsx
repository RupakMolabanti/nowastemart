"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useState } from "react";
import { PageHeader } from "../../components/layout/PageHeader";
import { apiFetch, getAccessToken } from "../../lib/api";
import { RequireFullManager } from "../../components/billing/RequireFullManager";

const PromoPosterBuilder = dynamic(
  () =>
    import("../../components/promotions/PromoPosterBuilder").then((m) => ({
      default: m.PromoPosterBuilder,
    })),
  {
    ssr: false,
    loading: () => <p className="muted">Loading poster builder…</p>,
  }
);

type AnyStore = {
  storeId?: string;
  StoreId?: string;
  name?: string;
  Name?: string;
};

type Tab = "posters" | "email";

export default function CampaignsPage() {
  const [token, setToken] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("posters");
  const [storeId, setStoreId] = useState("");
  const [stores, setStores] = useState<AnyStore[]>([]);
  const [message, setMessage] = useState(
    "Flash sale: near-expiry essentials now discounted. Limited stock available."
  );
  const [result, setResult] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setToken(getAccessToken());
  }, []);

  useEffect(() => {
    if (!token) return;
    apiFetch("/api/stores").then(async (res) => {
      if (!res.ok) return;
      const json = (await res.json()) as AnyStore[];
      setStores(json);
      const firstId = json?.[0]?.storeId ?? json?.[0]?.StoreId;
      if (firstId) setStoreId(firstId);
    });
  }, [token]);

  async function sendCampaign() {
    setLoading(true);
    setResult("");
    try {
      const res = await apiFetch(`/api/comms/broadcast-sale`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ storeId, message, sendEmail: true, sendWhatsApp: false }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.status === 401) {
        setResult("Please login first.");
        return;
      }
      setResult(
        res.ok
          ? `Campaign sent. Email delivered: ${body.emailSent ?? body.EmailSent ?? 0}`
          : `Campaign failed (${res.status})`
      );
    } finally {
      setLoading(false);
    }
  }

  if (!token) {
    return (
      <section>
        <h1 className="page-title">Promotions</h1>
        <p className="page-sub">Please login as an owner/admin.</p>
        <Link className="btn" href="/login">
          Go to Login
        </Link>
      </section>
    );
  }

  return (
    <RequireFullManager feature="Promotions">
    <section>
      <PageHeader
        badge="Marketing"
        title="Promotions"
        subtitle="Special offers, weekly deals, and back-in-stock posters — download or share on WhatsApp. Promote a poster on the customer home under Banners (free for now)."
      />

      <p className="muted" style={{ marginBottom: 12 }}>
        <Link href="/banners">Promote app banners →</Link>
      </p>

      <div className="promo-tabs">
        <button
          type="button"
          className={`promo-tab${tab === "posters" ? " active" : ""}`}
          onClick={() => setTab("posters")}
        >
          Promo posters
        </button>
        <button
          type="button"
          className={`promo-tab${tab === "email" ? " active" : ""}`}
          onClick={() => setTab("email")}
        >
          Email campaigns
        </button>
      </div>

      {tab === "posters" ? (
        <PromoPosterBuilder token={token} />
      ) : (
        <div className="grid">
          <div className="card wide">
            <h3 style={{ marginTop: 0 }}>Send email campaign</h3>
            <div className="grid" style={{ gap: 12 }}>
              <select
                className="input"
                style={{ maxWidth: 520 }}
                value={storeId}
                onChange={(e) => setStoreId(e.target.value)}
                disabled={stores.length === 0}
              >
                <option value="">{stores.length === 0 ? "Loading stores..." : "Select store"}</option>
                {stores.map((s) => {
                  const id = s.storeId ?? s.StoreId;
                  const name = s.name ?? s.Name ?? id;
                  return (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  );
                })}
              </select>
              <textarea className="textarea" value={message} onChange={(e) => setMessage(e.target.value)} />
              <button className="btn" onClick={sendCampaign} disabled={!storeId || loading}>
                {loading ? "Sending..." : "Send campaign"}
              </button>
              {result ? (
                <div className={result.includes("failed") || result.includes("Please") ? "error" : "success"}>
                  {result}
                </div>
              ) : null}
            </div>
          </div>
          <div className="card kpi">
            <div className="muted">Channel status</div>
            <div className="stat" style={{ fontSize: 20 }}>
              Email active
            </div>
            <div className="muted">Poster sharing uses WhatsApp on your device.</div>
          </div>
        </div>
      )}
    </section>
    </RequireFullManager>
  );
}
