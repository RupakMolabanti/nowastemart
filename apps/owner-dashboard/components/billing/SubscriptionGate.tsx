"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { apiFetch, getAccessToken } from "../../lib/api";

const ALLOWED_PREFIXES = [
  "/billing",
  "/login",
  "/register",
  "/profile",
  "/store/setup",
];

type StoreRow = { storeId?: string; StoreId?: string };

type BillingStatus = {
  isEntitled?: boolean;
  IsEntitled?: boolean;
};

/**
 * Hard-redirects owners to /billing when no store has an active subscription.
 * Billing, auth, profile, and store setup remain reachable.
 */
export function SubscriptionGate() {
  const pathname = usePathname();
  const router = useRouter();
  const checking = useRef(false);

  useEffect(() => {
    if (!getAccessToken()) return;
    if (ALLOWED_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return;

    if (checking.current) return;
    checking.current = true;

    void (async () => {
      try {
        const storesRes = await apiFetch("/api/stores");
        if (!storesRes.ok) return;
        const stores = (await storesRes.json()) as StoreRow[];
        if (stores.length === 0) {
          if (pathname !== "/store/setup") router.replace("/store/setup");
          return;
        }

        let anyEntitled = false;
        let firstStoreId = "";
        for (const store of stores) {
          const id = store.storeId ?? store.StoreId ?? "";
          if (!id) continue;
          if (!firstStoreId) firstStoreId = id;
          const statusRes = await apiFetch(`/api/billing/status?storeId=${encodeURIComponent(id)}`);
          if (!statusRes.ok) continue;
          const status = (await statusRes.json()) as BillingStatus;
          if (status.isEntitled ?? status.IsEntitled) {
            anyEntitled = true;
            break;
          }
        }

        if (!anyEntitled && firstStoreId) {
          router.replace(`/billing?storeId=${encodeURIComponent(firstStoreId)}`);
        }
      } finally {
        checking.current = false;
      }
    })();
  }, [pathname, router]);

  return null;
}
