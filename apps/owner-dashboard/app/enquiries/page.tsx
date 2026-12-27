"use client";

import { useEffect, useState } from "react";
import { PageHeader } from "../../components/layout/PageHeader";
import { apiFetch, getAccessToken } from "../../lib/api";
import { requestNavCountsRefresh } from "../../lib/navCounts";

type AnyStore = { storeId?: string; StoreId?: string; name?: string; Name?: string };

type EnquiryRow = {
  enquiryId?: string;
  EnquiryId?: string;
  storeId?: string;
  StoreId?: string;
  storeName?: string;
  StoreName?: string;
  customerName?: string;
  CustomerName?: string;
  customerEmail?: string;
  CustomerEmail?: string;
  subject?: string;
  Subject?: string;
  message?: string;
  Message?: string;
  status?: string | number;
  Status?: string | number;
  ownerReply?: string;
  OwnerReply?: string;
  createdAtUtc?: string;
  CreatedAtUtc?: string;
  repliedAtUtc?: string;
  RepliedAtUtc?: string;
};

function statusLabel(status: string | number | undefined): string {
  if (status == null) return "Open";
  const s = String(status);
  if (s === "0" || s === "Open") return "Open";
  if (s === "1" || s === "Answered") return "Answered";
  if (s === "2" || s === "Closed") return "Closed";
  return s;
}

export default function EnquiriesPage() {
  const [token, setToken] = useState<string | null>(() => getAccessToken());
  const [stores, setStores] = useState<AnyStore[]>([]);
  const [storeId, setStoreId] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [rows, setRows] = useState<EnquiryRow[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState("");

  useEffect(() => {
    setToken(getAccessToken());
  }, []);

  useEffect(() => {
    if (!token) return;
    void loadStores();
  }, [token]);

  useEffect(() => {
    if (storeId) void loadEnquiries();
  }, [storeId, statusFilter]);

  async function loadStores() {
    const res = await apiFetch("/api/stores");
    if (!res.ok) return;
    const json = (await res.json()) as AnyStore[];
    setStores(json);
    const first = json?.[0]?.storeId ?? json?.[0]?.StoreId;
    if (first) setStoreId(first);
  }

  async function loadEnquiries() {
    if (!storeId) return;
    setLoading(true);
    setStatus("");
    try {
      const params = new URLSearchParams({ storeId });
      if (statusFilter) params.set("status", statusFilter);
      const res = await apiFetch(`/api/enquiries?${params}`);
      if (!res.ok) {
        setStatus(`Failed to load inquiries (${res.status}).`);
        return;
      }
      setRows((await res.json()) as EnquiryRow[]);
      requestNavCountsRefresh();
    } finally {
      setLoading(false);
    }
  }

  const selected = rows.find((r) => (r.enquiryId ?? r.EnquiryId) === selectedId) ?? null;

  async function sendReply(close: boolean) {
    if (!selectedId || !reply.trim()) {
      setStatus("Enter a reply first.");
      return;
    }
    setLoading(true);
    setStatus("");
    try {
      const res = await apiFetch(`/api/enquiries/${selectedId}/reply`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reply: reply.trim(), close }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setStatus((body as { message?: string }).message ?? `Reply failed (${res.status}).`);
        return;
      }
      setReply("");
      setStatus(close ? "Reply sent and inquiry closed." : "Reply sent.");
      await loadEnquiries();
    } finally {
      setLoading(false);
    }
  }

  async function closeEnquiry(id: string) {
    setLoading(true);
    try {
      const res = await apiFetch(`/api/enquiries/${id}/close`, { method: "POST" });
      if (!res.ok) {
        setStatus(`Could not close (${res.status}).`);
        return;
      }
      setStatus("Inquiry closed.");
      await loadEnquiries();
    } finally {
      setLoading(false);
    }
  }

  if (!token) {
    return (
      <>
        <PageHeader title="Inquiries" subtitle="Customer questions about your store" />
        <p className="muted">Sign in to view inquiries.</p>
      </>
    );
  }

  return (
    <>
      <PageHeader title="Inquiries" subtitle="Questions from customers about your store" />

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
        <select className="input" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="">All</option>
          <option value="Open">Open</option>
          <option value="Answered">Answered</option>
          <option value="Closed">Closed</option>
        </select>
        <button type="button" className="btn-secondary" onClick={() => void loadEnquiries()} disabled={loading}>
          Refresh
        </button>
      </div>

      {status ? <p className="muted">{status}</p> : null}

      <div style={{ display: "grid", gridTemplateColumns: "minmax(260px, 1fr) minmax(320px, 1.2fr)", gap: 16 }}>
        <div className="panel" style={{ padding: 12 }}>
          <h3 style={{ marginTop: 0 }}>Inbox</h3>
          {loading && rows.length === 0 ? <p className="muted">Loadingâ€¦</p> : null}
          {rows.length === 0 && !loading ? <p className="muted">No inquiries yet.</p> : null}
          <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 8 }}>
            {rows.map((row) => {
              const id = row.enquiryId ?? row.EnquiryId ?? "";
              const active = id === selectedId;
              return (
                <li key={id}>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedId(id);
                      setReply("");
                    }}
                    className={active ? "btn-primary" : "btn-secondary"}
                    style={{ width: "100%", textAlign: "left" }}
                  >
                    <div style={{ fontWeight: 700 }}>{row.subject ?? row.Subject}</div>
                    <div className="muted" style={{ fontSize: 13 }}>
                      {row.customerName ?? row.CustomerName} Â· {statusLabel(row.status ?? row.Status)}
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="panel" style={{ padding: 14 }}>
          {!selected ? (
            <p className="muted">Select an inquiry to read and reply.</p>
          ) : (
            <>
              <h3 style={{ marginTop: 0 }}>{selected.subject ?? selected.Subject}</h3>
              <p className="muted">
                From {selected.customerName ?? selected.CustomerName}
                {selected.customerEmail ?? selected.CustomerEmail
                  ? ` Â· ${selected.customerEmail ?? selected.CustomerEmail}`
                  : ""}{" "}
                Â· {statusLabel(selected.status ?? selected.Status)}
              </p>
              <p style={{ whiteSpace: "pre-wrap" }}>{selected.message ?? selected.Message}</p>
              {(selected.ownerReply ?? selected.OwnerReply) ? (
                <div style={{ marginTop: 12, padding: 12, background: "var(--bg-elevated, #f8fafc)", borderRadius: 8 }}>
                  <strong>Your latest reply</strong>
                  <p style={{ whiteSpace: "pre-wrap", marginBottom: 0 }}>{selected.ownerReply ?? selected.OwnerReply}</p>
                </div>
              ) : null}
              {statusLabel(selected.status ?? selected.Status) === "Open" &&
              (selected.ownerReply ?? selected.OwnerReply) ? (
                <p className="muted" style={{ marginTop: 8 }}>
                  Customer sent a follow-up — reply again below.
                </p>
              ) : null}
              {statusLabel(selected.status ?? selected.Status) !== "Closed" ? (
                <>
                  <label style={{ display: "block", marginTop: 16 }}>
                    Reply
                    <textarea
                      value={reply}
                      onChange={(e) => setReply(e.target.value)}
                      rows={5}
                      style={{ width: "100%", marginTop: 6 }}
                      placeholder="Write a reply to the customerâ€¦"
                    />
                  </label>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
                    <button type="button" className="btn-primary" disabled={loading} onClick={() => void sendReply(false)}>
                      Send reply
                    </button>
                    <button type="button" className="btn-secondary" disabled={loading} onClick={() => void sendReply(true)}>
                      Reply & close
                    </button>
                    <button
                      type="button"
                      className="btn-secondary"
                      disabled={loading}
                      onClick={() => void closeEnquiry(selected.enquiryId ?? selected.EnquiryId ?? "")}
                    >
                      Close without reply
                    </button>
                  </div>
                </>
              ) : null}
            </>
          )}
        </div>
      </div>
    </>
  );
}
