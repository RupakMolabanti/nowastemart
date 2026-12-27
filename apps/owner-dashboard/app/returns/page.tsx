"use client";

import { useEffect, useState } from "react";
import { apiFetch, getAccessToken } from "../../lib/api";
import { PageHeader } from "../../components/layout/PageHeader";
import { EmptyState } from "../../components/ui/EmptyState";
import { StatusBanner } from "../../components/ui/StatusBanner";

type AnyStore = { storeId?: string; StoreId?: string; name?: string; Name?: string };

type ReturnRow = {
  returnRequestId?: string;
  ReturnRequestId?: string;
  orderId?: string;
  OrderId?: string;
  reason?: string;
  Reason?: string;
  imageUrl?: string;
  ImageUrl?: string;
  refundToWallet?: boolean;
  RefundToWallet?: boolean;
  paymentMethod?: string | number;
  PaymentMethod?: string | number;
  totalAmount?: number;
  TotalAmount?: number;
  customerFullName?: string;
  CustomerFullName?: string;
  customerEmail?: string;
  CustomerEmail?: string;
  customerPhone?: string;
  CustomerPhone?: string;
  requestedAtUtc?: string;
  RequestedAtUtc?: string;
};

function pick<T>(obj: Record<string, unknown>, camel: string, pascal: string): T | undefined {
  return (obj[camel] ?? obj[pascal]) as T | undefined;
}

function isCod(pm: string | number | undefined): boolean {
  if (pm == null) return false;
  if (typeof pm === "number") return pm === 1;
  return String(pm) === "CashOnDelivery" || String(pm) === "1";
}

export default function ReturnsPage() {
  const [token, setToken] = useState<string | null>(() => getAccessToken());
  const [stores, setStores] = useState<AnyStore[]>([]);
  const [storeId, setStoreId] = useState("");
  const [rows, setRows] = useState<ReturnRow[]>([]);
  const [status, setStatus] = useState("");
  const [statusTone, setStatusTone] = useState<"success" | "error" | "info">("info");
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    setToken(getAccessToken());
  }, []);

  useEffect(() => {
    if (!token) return;
    void loadStores();
  }, [token]);

  useEffect(() => {
    if (!token || !storeId) return;
    void loadReturns();
  }, [token, storeId]);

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

  async function loadReturns() {
    setLoading(true);
    report("");
    try {
      const res = await apiFetch(`/api/orders/returns?storeId=${encodeURIComponent(storeId)}`);
      if (!res.ok) {
        report(`Could not load returns (${res.status})`, "error");
        return;
      }
      setRows((await res.json()) as ReturnRow[]);
    } finally {
      setLoading(false);
    }
  }

  async function review(returnRequestId: string, action: "approve" | "reject") {
    const notes =
      action === "reject"
        ? window.prompt("Optional note for the customer:", "") 
        : window.prompt("Optional note (shown to customer):", "");
    if (notes === null) return;

    setBusyId(returnRequestId);
    try {
      const res = await apiFetch(`/api/orders/returns/${returnRequestId}/${action}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notes: notes.trim() || null }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        report(body?.message ?? body?.title ?? `${action} failed (${res.status})`, "error");
        return;
      }
      report(action === "approve" ? "Return approved — credit issued if applicable." : "Return rejected.", "success");
      await loadReturns();
    } finally {
      setBusyId(null);
    }
  }

  if (!token) {
    return (
      <section>
        <PageHeader title="Returns" subtitle="Sign in to review customer return requests." />
        <EmptyState title="Sign in required" hint="Use Login in the account menu." />
      </section>
    );
  }

  return (
    <section>
      <PageHeader
        title="Returns"
        subtitle="Photo return requests. Approve COD to issue store credit; reject to notify the customer."
      />

      <div className="toolbar" style={{ marginBottom: 12 }}>
        <label className="field" style={{ maxWidth: 280 }}>
          Store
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
        </label>
        <button type="button" className="btn-secondary" onClick={() => void loadReturns()} disabled={loading}>
          Refresh
        </button>
      </div>

      {status ? <StatusBanner tone={statusTone}>{status}</StatusBanner> : null}

      {loading && rows.length === 0 ? <p className="muted">Loading…</p> : null}
      {!loading && rows.length === 0 ? (
        <EmptyState title="No pending returns" hint="When a customer submits a photo return, it shows up here." />
      ) : null}

      <div className="ops-list">
        {rows.map((row) => {
          const id = pick<string>(row as Record<string, unknown>, "returnRequestId", "ReturnRequestId") ?? "";
          const imageUrl = pick<string>(row as Record<string, unknown>, "imageUrl", "ImageUrl") ?? "";
          const reason = pick<string>(row as Record<string, unknown>, "reason", "Reason") ?? "";
          const total = pick<number>(row as Record<string, unknown>, "totalAmount", "TotalAmount") ?? 0;
          const pm = pick<string | number>(row as Record<string, unknown>, "paymentMethod", "PaymentMethod");
          const when = pick<string>(row as Record<string, unknown>, "requestedAtUtc", "RequestedAtUtc");
          const busy = busyId === id;
          const cod = isCod(pm);

          return (
            <article key={id} className="ops-row">
              <div className="ops-row-main" style={{ alignItems: "flex-start", gap: 16 }}>
                {imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={imageUrl}
                    alt="Return evidence"
                    width={120}
                    height={120}
                    style={{ borderRadius: 8, objectFit: "cover", background: "var(--theme-60)" }}
                  />
                ) : null}
                <div style={{ flex: 1 }}>
                  <strong>
                    {pick<string>(row as Record<string, unknown>, "customerFullName", "CustomerFullName") ?? "Customer"}
                    {cod ? " · COD" : ""}
                  </strong>
                  <div className="muted" style={{ fontSize: 13 }}>
                    {pick<string>(row as Record<string, unknown>, "customerEmail", "CustomerEmail")}{" "}
                    {pick<string>(row as Record<string, unknown>, "customerPhone", "CustomerPhone")}
                  </div>
                  <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                    Order {pick<string>(row as Record<string, unknown>, "orderId", "OrderId")} · ${total.toFixed(2)}
                    {when ? ` · ${new Date(when).toLocaleString()}` : ""}
                  </div>
                  <p style={{ margin: "8px 0 0", fontSize: 14 }}>{reason}</p>
                  <p className="muted" style={{ margin: "4px 0 0", fontSize: 12 }}>
                    On approve: {cod || pick(row as Record<string, unknown>, "refundToWallet", "RefundToWallet")
                      ? "store wallet credit"
                      : "bank/card refund (manual)"}
                  </p>
                </div>
                <div className="ops-row-actions">
                  <button type="button" className="btn" disabled={busy} onClick={() => void review(id, "approve")}>
                    Approve
                  </button>
                  <button type="button" className="btn-secondary" disabled={busy} onClick={() => void review(id, "reject")}>
                    Reject
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
