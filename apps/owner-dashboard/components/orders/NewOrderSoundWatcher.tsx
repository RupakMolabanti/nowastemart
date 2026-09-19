"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch, getAccessToken, AUTH_CHANGED_EVENT } from "../../lib/api";
import { startNewOrderAlertLoop, unlockOrderAlertAudio } from "../../lib/orderAlertSound";

type StoreRow = { storeId?: string; StoreId?: string };
type OrderRow = { orderId?: string; OrderId?: string };

const POLL_MS = 12_000;

/**
 * Poll for new orders. When one arrives, loop an alert sound and show a full-screen
 * prompt until the owner clicks through to /orders.
 */
export function NewOrderSoundWatcher() {
  const router = useRouter();
  const knownIdsRef = useRef<Set<string> | null>(null);
  const storeIdRef = useRef<string>("");
  const stopSoundRef = useRef<(() => void) | null>(null);
  const [alertCount, setAlertCount] = useState(0);
  const [alertVisible, setAlertVisible] = useState(false);

  useEffect(() => {
    const unlock = () => unlockOrderAlertAudio();
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  useEffect(() => {
    return () => {
      stopSoundRef.current?.();
      stopSoundRef.current = null;
    };
  }, []);

  function beginAlert(newCount: number) {
    setAlertCount((prev) => prev + newCount);
    setAlertVisible(true);
    if (!stopSoundRef.current) {
      unlockOrderAlertAudio();
      stopSoundRef.current = startNewOrderAlertLoop();
    }
  }

  function acknowledgeAlert() {
    stopSoundRef.current?.();
    stopSoundRef.current = null;
    setAlertVisible(false);
    setAlertCount(0);
    router.push("/orders");
  }

  useEffect(() => {
    let cancelled = false;
    let intervalId = 0;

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

        const res = await apiFetch(`/api/orders?storeId=${encodeURIComponent(storeId)}`);
        if (!res.ok) return;
        const list = (await res.json()) as OrderRow[];
        const ids = list.map((o) => o.orderId ?? o.OrderId ?? "").filter(Boolean);

        if (knownIdsRef.current === null) {
          knownIdsRef.current = new Set(ids);
          return;
        }

        const known = knownIdsRef.current;
        const newcomers = ids.filter((id) => !known.has(id));
        for (const id of ids) known.add(id);
        if (known.size > 500) {
          knownIdsRef.current = new Set(ids);
        }

        if (newcomers.length > 0) {
          beginAlert(newcomers.length);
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
      knownIdsRef.current = null;
      storeIdRef.current = "";
      stopSoundRef.current?.();
      stopSoundRef.current = null;
      setAlertVisible(false);
      setAlertCount(0);
      if (getAccessToken()) start();
      else window.clearInterval(intervalId);
    }

    start();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener(AUTH_CHANGED_EVENT, onAuth);
    window.addEventListener("focus", onVisibility);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener(AUTH_CHANGED_EVENT, onAuth);
      window.removeEventListener("focus", onVisibility);
    };
  }, []);

  if (!alertVisible) return null;

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="new-order-alert-title"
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
          maxWidth: 420,
          width: "100%",
          boxShadow: "0 20px 50px rgba(0,0,0,0.35)",
          textAlign: "center",
        }}
      >
        <h2 id="new-order-alert-title" style={{ margin: "0 0 8px", fontSize: 22 }}>
          New order{alertCount > 1 ? `s (${alertCount})` : ""}
        </h2>
        <p className="muted" style={{ margin: "0 0 20px", fontSize: 14 }}>
          A customer just placed an order. Open Orders to review it — the alert sound will stop when you continue.
        </p>
        <button type="button" className="btn" style={{ width: "100%", minHeight: 44 }} onClick={acknowledgeAlert}>
          Go to Orders
        </button>
      </div>
    </div>
  );
}