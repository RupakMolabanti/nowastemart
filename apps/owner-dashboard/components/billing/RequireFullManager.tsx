"use client";

import { useEffect, useState } from "react";
import { apiFetch, getAccessToken } from "../../lib/api";
import {
  hasFullManagerAccess,
  normalizePlan,
  PlanUpgradePanel,
  type StorePlanKind,
} from "../../lib/billing/plans";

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
 * Renders children only when the first entitled store is on Full Manager or Super Manager.
 * Presence (or none) sees an upgrade panel instead.
 */
export function RequireFullManager({
  children,
  feature,
}: {
  children: React.ReactNode;
  feature: string;
}) {
  const [plan, setPlan] = useState<StorePlanKind | null>(null);
  const [storeId, setStoreId] = useState("");

  useEffect(() => {
    if (!getAccessToken()) {
      setPlan("None");
      return;
    }

    void (async () => {
      try {
        const storesRes = await apiFetch("/api/stores");
        if (!storesRes.ok) {
          setPlan("None");
          return;
        }
        const stores = (await storesRes.json()) as StoreRow[];
        let best: StorePlanKind = "None";
        let bestId = "";
        for (const store of stores) {
          const id = store.storeId ?? store.StoreId ?? "";
          if (!id) continue;
          const statusRes = await apiFetch(`/api/billing/status?storeId=${encodeURIComponent(id)}`);
          if (!statusRes.ok) continue;
          const status = (await statusRes.json()) as BillingStatus;
          const entitled = status.isEntitled ?? status.IsEntitled ?? false;
          const exempt = status.isBillingExempt ?? status.IsBillingExempt ?? false;
          const p = normalizePlan(status.plan ?? status.Plan);
          if (!entitled && !exempt) continue;
          if (!bestId) bestId = id;
          if (hasFullManagerAccess(p)) {
            best = p;
            bestId = id;
            break;
          }
          if (best === "None") best = p;
        }
        setStoreId(bestId);
        setPlan(best);
      } catch {
        setPlan("None");
      }
    })();
  }, []);

  if (plan === null) {
    return <p className="muted">Checking plan…</p>;
  }

  if (!hasFullManagerAccess(plan)) {
    return <PlanUpgradePanel feature={feature} storeId={storeId || undefined} />;
  }

  return <>{children}</>;
}
