"use client";

import Link from "next/link";

/** Routes available on Presence (and Full Manager). */
export const PRESENCE_ROUTES = [
  "/",
  "/products",
  "/inventory",
  "/orders",
  "/enquiries",
  "/banners",
  "/billing",
  "/profile",
  "/store/setup",
] as const;

/** Routes that require Full Manager. */
export const FULL_MANAGER_ROUTES = [
  "/restock-planning",
  "/todos",
  "/alerts",
  "/analytics",
  "/campaigns",
  "/clearance",
  "/integrations",
] as const;

export type StorePlanKind = "None" | "Presence" | "FullManager";

export function normalizePlan(raw: string | null | undefined): StorePlanKind {
  const key = (raw ?? "None").trim().toLowerCase();
  if (key === "presence") return "Presence";
  if (key === "fullmanager" || key === "full_manager" || key === "manager") return "FullManager";
  if (key === "exempt") return "FullManager";
  return "None";
}

export function isPresenceAllowedPath(pathname: string): boolean {
  return PRESENCE_ROUTES.some((href) => {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  });
}

export function isFullManagerOnlyPath(pathname: string): boolean {
  return FULL_MANAGER_ROUTES.some(
    (href) => pathname === href || pathname.startsWith(`${href}/`)
  );
}

export function PlanUpgradePanel({
  feature = "This feature",
  storeId,
}: {
  feature?: string;
  storeId?: string;
}) {
  const href = storeId ? `/billing?storeId=${encodeURIComponent(storeId)}` : "/billing";
  return (
    <div className="card stack-md" style={{ maxWidth: 520, padding: 20 }}>
      <h2 style={{ margin: 0 }}>Full Manager required</h2>
      <p className="muted" style={{ margin: 0 }}>
        {feature} is included in Full Manager (A$35/month). Presence covers listing, products, stock,
        orders, and enquiries.
      </p>
      <Link className="btn" href={href}>
        Upgrade on Billing
      </Link>
    </div>
  );
}