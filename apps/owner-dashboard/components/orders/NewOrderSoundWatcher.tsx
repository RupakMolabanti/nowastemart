"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch, getAccessToken, AUTH_CHANGED_EVENT } from "../../lib/api";
import {
  isOpsAlertAudioUnlocked,
  onOpsAlertAudioUnlock,
  startOpsAlertLoop,
  unlockOpsAlertAudio,
  type OpsAlertKind,
} from "../../lib/orderAlertSound";
import { clearNavCounts, onNavCountsRefresh, setNavCount } from "../../lib/navCounts";

type StoreRow = { storeId?: string; StoreId?: string };
type OrderRow = { orderId?: string; OrderId?: string };
type EnquiryRow = { enquiryId?: string; EnquiryId?: string };

const POLL_MS = 10_000;
const COUNTS_EVERY_N_POLLS = 3;
const ALERT_TYPES = ["ExpiryAlert", "LowStock", "SlowMovingStock", "ShelfVacancyRisk"];

type PendingAlerts = { orders: number; queries: number };

/** Older API deployments have no /ids endpoint; fall back to the full list. */
async function fetchIds<T>(
  idsPath: string,
  listPath: string,
  idOf: (row: T) => string | undefined,
): Promise<string[] | null> {
  const res = await apiFetch(idsPath);
  if (res.ok) return ((await res.json()) as string[]).filter(Boolean);
  if (res.status !== 404 && res.status !== 405) return null;
  const listRes = await apiFetch(listPath);
  if (!listRes.ok) return null;
  return ((await listRes.json()) as T[]).map((row) => idOf(row) ?? "").filter(Boolean);
}

/**
 * Poll for new orders and customer inquiries. Loop spoken "Order" / "Inquiry"
 * and show a full-screen prompt until the owner opens the matching page.
 */
export function NewOrderSoundWatcher() {
  const router = useRouter();
  const knownOrderIdsRef = useRef<Set<string> | null>(null);
  const knownEnquiryIdsRef = useRef<Set<string> | null>(null);
  const storeIdRef = useRef<string>("");
  const stopSoundRef = useRef<(() => void) | null>(null);
  const soundKindRef = useRef<OpsAlertKind | null>(null);
  const [pending, setPending] = useState<PendingAlerts>({ orders: 0, queries: 0 });
  const [audioReady, setAudioReady] = useState(false);
  const [authed, setAuthed] = useState(false);

  const alertVisible = pending.orders > 0 || pending.queries > 0;

  useEffect(() => {
    setAuthed(Boolean(getAccessToken()));
    setAudioReady(isOpsAlertAudioUnlocked());
    const offUnlock = onOpsAlertAudioUnlock(() => setAudioReady(true));
    const onAuth = () => setAuthed(Boolean(getAccessToken()));
    window.addEventListener(AUTH_CHANGED_EVENT, onAuth);
    return () => {
      offUnlock();
      window.removeEventListener(AUTH_CHANGED_EVENT, onAuth);
    };
  }, []);

  useEffect(() => {
    const unlock = () => unlockOpsAlertAudio();
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    window.addEventListener("touchstart", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      window.removeEventListener("touchstart", unlock);
    };
  }, []);

  useEffect(() => {
    return () => {
      stopSoundRef.current?.();
      stopSoundRef.current = null;
    };
  }, []);

  // Keep spoken loop in sync with pending alerts (Order preferred when both).
  useEffect(() => {
    const kind: OpsAlertKind | null =
      pending.orders > 0 ? "order" : pending.queries > 0 ? "query" : null;

    if (!kind) {
      stopSoundRef.current?.();
      stopSoundRef.current = null;
      soundKindRef.current = null;
      return;
    }

    if (soundKindRef.current === kind && stopSoundRef.current) return;

    stopSoundRef.current?.();
    unlockOpsAlertAudio();
    stopSoundRef.current = startOpsAlertLoop(kind);
    soundKindRef.current = kind;
  }, [pending.orders, pending.queries]);

  function bumpAlerts(delta: Partial<PendingAlerts>) {
    setPending((prev) => ({
      orders: prev.orders + (delta.orders ?? 0),
      queries: prev.queries + (delta.queries ?? 0),
    }));
  }

  function acknowledge(kind: OpsAlertKind) {
    unlockOpsAlertAudio();
    setPending((prev) =>
      kind === "order"
        ? { orders: 0, queries: prev.queries }
        : { orders: prev.orders, queries: 0 },
    );
    router.push(kind === "order" ? "/orders" : "/enquiries");
  }

  useEffect(() => {
    let cancelled = false;
    let intervalId = 0;
    let pollCount = 0;

    async function refreshBadgeCounts(query: string) {
      const [enquiriesRes, alertsRes] = await Promise.all([
        apiFetch(`/api/enquiries/open-count?${query}`).catch(() => null),
        apiFetch("/api/notifications/unread-counts").catch(() => null),
      ]);
      if (enquiriesRes?.ok) {
        const body = (await enquiriesRes.json()) as { open?: number; Open?: number };
        setNavCount("enquiries", body.open ?? body.Open ?? 0);
      }
      if (alertsRes?.ok) {
        const body = (await alertsRes.json()) as Record<string, number>;
        setNavCount("alerts", ALERT_TYPES.reduce((sum, type) => sum + (body[type] ?? 0), 0));
      }
    }

    const offRefresh = onNavCountsRefresh(() => {
      pollCount = 0;
      void poll();
    });

    async function resolveStoreId(): Promise<string> {
      const cached = sessionStorage.getItem("ownerBillingStoreId") ?? "";
      if (cached) return cached;
      const res = await apiFetch("/api/stores");
      if (!res.ok) return "";
      const stores = (await res.json()) as StoreRow[];
      const id = stores[0]?.storeId ?? stores[0]?.StoreId ?? "";
      if (id) sessionStorage.setItem("ownerBillingStoreId", id);
      return id;
    }

    async function poll() {
      if (cancelled || document.visibilityState === "hidden") return;
      if (!getAccessToken()) return;

      try {
        if (!storeIdRef.current) {
          storeIdRef.current = await resolveStoreId();
        }
        const storeId = storeIdRef.current;
        if (!storeId) return;

        const query = `storeId=${encodeURIComponent(storeId)}`;
        if (pollCount++ % COUNTS_EVERY_N_POLLS === 0) void refreshBadgeCounts(query);
        const [orderIds, enquiryIds] = await Promise.all([
          fetchIds(`/api/orders/ids?${query}`, `/api/orders?${query}`, (row: OrderRow) => row.orderId ?? row.OrderId),
          fetchIds(
            `/api/enquiries/ids?${query}`,
            `/api/enquiries?${query}`,
            (row: EnquiryRow) => row.enquiryId ?? row.EnquiryId,
          ),
        ]);

        if (orderIds) {
          const ids = orderIds;
          setNavCount("orders", ids.length);
          if (knownOrderIdsRef.current === null) {
            knownOrderIdsRef.current = new Set(ids);
          } else {
            const known = knownOrderIdsRef.current;
            const newcomers = ids.filter((id) => !known.has(id));
            for (const id of ids) known.add(id);
            if (known.size > 500) knownOrderIdsRef.current = new Set(ids);
            if (newcomers.length > 0) bumpAlerts({ orders: newcomers.length });
          }
        }

        if (enquiryIds) {
          const ids = enquiryIds;
          if (knownEnquiryIdsRef.current === null) {
            knownEnquiryIdsRef.current = new Set(ids);
          } else {
            const known = knownEnquiryIdsRef.current;
            const newcomers = ids.filter((id) => !known.has(id));
            for (const id of ids) known.add(id);
            if (known.size > 500) knownEnquiryIdsRef.current = new Set(ids);
            if (newcomers.length > 0) bumpAlerts({ queries: newcomers.length });
          }
        }
      } catch {
        /* ignore */
      }
    }

    function start() {
      if (!getAccessToken()) return;
      void poll();
      window.clearInterval(intervalId);
      intervalId = window.setInterval(() => void poll(), POLL_MS);
    }

    function onVisibility() {
      if (document.visibilityState === "visible") void poll();
    }

    function onAuth() {
      knownOrderIdsRef.current = null;
      knownEnquiryIdsRef.current = null;
      storeIdRef.current = "";
      pollCount = 0;
      clearNavCounts();
      stopSoundRef.current?.();
      stopSoundRef.current = null;
      soundKindRef.current = null;
      setPending({ orders: 0, queries: 0 });
      if (getAccessToken()) start();
      else window.clearInterval(intervalId);
    }

    start();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener(AUTH_CHANGED_EVENT, onAuth);
    window.addEventListener("focus", onVisibility);

    return () => {
      cancelled = true;
      offRefresh();
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener(AUTH_CHANGED_EVENT, onAuth);
      window.removeEventListener("focus", onVisibility);
    };
  }, []);

  return (
    <>
      {authed && !audioReady ? (
        <button
          type="button"
          onClick={() => unlockOpsAlertAudio()}
          style={{
            position: "fixed",
            right: 16,
            bottom: 16,
            zIndex: 9990,
            border: "1px solid var(--border, #e2e8f0)",
            background: "var(--surface, #fff)",
            color: "var(--text, #0f172a)",
            borderRadius: 999,
            padding: "10px 14px",
            fontSize: 13,
            fontWeight: 700,
            boxShadow: "0 8px 24px rgba(15,23,42,0.18)",
            cursor: "pointer",
          }}
        >
          Enable order &amp; inquiry alerts
        </button>
      ) : null}

      {alertVisible ? (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="ops-alert-title"
          onPointerDown={() => unlockOpsAlertAudio()}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 10000,
            background: "rgba(15, 23, 42, 0.72)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 24,
          }}
        >
          <div
            style={{
              background: "var(--surface, #fff)",
              color: "var(--text, #0f172a)",
              borderRadius: 12,
              padding: "28px 32px",
              maxWidth: 440,
              width: "100%",
              boxShadow: "0 20px 50px rgba(0,0,0,0.35)",
              textAlign: "center",
            }}
          >
            <h2 id="ops-alert-title" style={{ margin: "0 0 8px", fontSize: 22 }}>
              {pending.orders > 0 && pending.queries > 0
                ? "New order & inquiry"
                : pending.orders > 0
                  ? `New order${pending.orders > 1 ? `s (${pending.orders})` : ""}`
                  : `New quer${pending.queries > 1 ? `ies (${pending.queries})` : "y"}`}
            </h2>
            <p className="muted" style={{ margin: "0 0 20px", fontSize: 14 }}>
              {pending.orders > 0 && pending.queries > 0
                ? "Open Orders or Inquiries to review — the spoken alert stops when you continue."
                : pending.orders > 0
                  ? 'A customer just placed an order. Open Orders to review it — the alert keeps saying "Order" until you continue.'
                  : 'A customer just sent an inquiry. Open Inquiries to reply — the alert keeps saying "Inquiry" until you continue.'}
            </p>
            <div style={{ display: "grid", gap: 10 }}>
              {pending.orders > 0 ? (
                <button
                  type="button"
                  className="btn"
                  style={{ width: "100%", minHeight: 44 }}
                  onClick={() => acknowledge("order")}
                >
                  Go to Orders
                </button>
              ) : null}
              {pending.queries > 0 ? (
                <button
                  type="button"
                  className="btn"
                  style={{ width: "100%", minHeight: 44 }}
                  onClick={() => acknowledge("query")}
                >
                  Go to Inquiries
                </button>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}