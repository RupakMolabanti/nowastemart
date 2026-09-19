"use client";

import { useEffect, useRef } from "react";
import { apiFetch, getAccessToken, AUTH_CHANGED_EVENT } from "../../lib/api";
import { playNewOrderAlertSound, unlockOrderAlertAudio } from "../../lib/orderAlertSound";

type StoreRow = { storeId?: string; StoreId?: string };
type OrderRow = { orderId?: string; OrderId?: string };

const POLL_MS = 12_000;

/**
 * While the manager site is open, poll for new orders and play an alert sound.
 * Seeds known IDs on first fetch so existing open orders do not chime.
 */
export function NewOrderSoundWatcher() {
  const knownIdsRef = useRef<Set<string> | null>(null);
  const storeIdRef = useRef<string>("");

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
        const ids = list
          .map((o) => o.orderId ?? o.OrderId ?? "")
          .filter(Boolean);

        if (knownIdsRef.current === null) {
          knownIdsRef.current = new Set(ids);
          return;
        }

        const known = knownIdsRef.current;
        const newcomers = ids.filter((id) => !known.has(id));
        for (const id of ids) known.add(id);
        // Drop ids that disappeared so re-opened historical lists don't grow forever
        if (known.size > 500) {
          knownIdsRef.current = new Set(ids);
        }

        if (newcomers.length > 0) {
          playNewOrderAlertSound();
        }
      } catch {
        /* ignore network blips */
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

  return null;
}
