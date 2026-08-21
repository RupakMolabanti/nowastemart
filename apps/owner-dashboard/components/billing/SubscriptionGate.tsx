"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { apiFetch, getAccessToken } from "../../lib/api";
import { isPresenceAllowedPath, normalizePlan } from "../../lib/billing/plans";

const ALWAYS_ALLOWED = ["/billing", "/login", "/register", "/profile", "/store/setup"];

type StoreRow = { storeId?: string; StoreId?: string };

type BillingStatus = {
  isEntitled?: boolean;
  IsEntitled?: boolean;
  plan?: string;
  Plan?: string;
  isBillingExempt?: boolean;
  IsBillingExempt?: boolean;
};

/**
 * Redirects to billing when no store has Presence or Full Manager.
 * Presence users may use Presence routes; Full-only pages show an upgrade panel instead.
 */
export function SubscriptionGate() {
  const pathname = usePathname();
  const router = useRouter();
  const checking = useRef(false);

  useEffect(() => {
    if (!getAccessToken()) return;
    if (ALWAYS_ALLOWED.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return;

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
        let bestPlan = "None";
        for (const store of stores) {
          const id = store.storeId ?? store.StoreId ?? "";
          if (!id) continue;
          if (!firstStoreId) firstStoreId = id;
          const statusRes = await apiFetch(`/api/billing/status?storeId=${encodeURIComponent(id)}`);
          if (!statusRes.ok) continue;
          const status = (await statusRes.json()) as BillingStatus;
          const entitled = status.isEntitled ?? status.IsEntitled ?? false;
          const exempt = status.isBillingExempt ?? status.IsBillingExempt ?? false;
          if (entitled || exempt) {
            anyEntitled = true;
            bestPlan = exempt ? "FullManager" : normalizePlan(status.plan ?? status.Plan);
            if (typeof window !== "undefined") {
              sessionStorage.setItem("ownerStorePlan", bestPlan);
              sessionStorage.setItem("ownerBillingStoreId", id);
            }
            break;
          }
        }

        if (!anyEntitled && firstStoreId) {
          router.replace(`/billing?storeId=${encodeURIComponent(firstStoreId)}`);
          return;
        }

        // Presence users on Full-only paths: leave page mounted; RequireFullManager shows upgrade.
        if (bestPlan === "Presence" && !isPresenceAllowedPath(pathname)) {
          return;
        }
      } finally {
        checking.current = false;
      }
    })();
  }, [pathname, router]);

  return null;
}
