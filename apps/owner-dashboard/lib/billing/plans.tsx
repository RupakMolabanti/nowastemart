"use client";

import Link from "next/link";

/** Routes available on Presence (and higher plans). */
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

/** Routes that require Full Manager or Super Manager. */
export const FULL_MANAGER_ROUTES = [
  "/restock-planning",
  "/todos",
  "/alerts",
  "/analytics",
  "/campaigns",
  "/clearance",
  "/integrations",
] as const;

export type StorePlanKind = "None" | "Presence" | "FullManager" | "SuperManager";

export function normalizePlan(raw: string | null | undefined): StorePlanKind {
  const key = (raw ?? "None").trim().toLowerCase();
  if (key === "presence") return "Presence";
  if (key === "fullmanager" || key === "full_manager" || key === "manager") return "FullManager";
  if (key === "supermanager" || key === "super_manager" || key === "super") return "SuperManager";
  if (key === "exempt") return "FullManager";
  return "None";
}

export function hasFullManagerAccess(plan: StorePlanKind): boolean {
  return plan === "FullManager" || plan === "SuperManager";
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

export const SUPER_MANAGER_DESCRIPTION =
  "Everything in Full Manager, plus a dedicated remote employee for your store who can categorise products, add product images, manage promotions, and enter invoices when you send them.";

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
        {feature} is included in Full Manager (A$35/month) and Super Manager. Presence covers listing,
        products, stock, orders, and inquiries.
      </p>
      <Link className="btn" href={href}>
        Upgrade on Billing
      </Link>
    </div>
  );
}
