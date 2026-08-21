"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { SubscriptionGate } from "../billing/SubscriptionGate";
import { AccountMenu } from "./AccountMenu";
import { StoreLogo } from "./StoreLogo";
import {
  normalizePlan,
  type StorePlanKind,
} from "../../lib/billing/plans";
import { apiFetch, getAccessToken, AUTH_CHANGED_EVENT } from "../../lib/api";

const NAV_MAIN = [
  { href: "/", label: "Overview", icon: "◆" },
  { href: "/products", label: "Products", icon: "▦" },
  { href: "/restock-planning", label: "Order plan", icon: "▤", fullOnly: true },
  { href: "/inventory", label: "Inventory", icon: "◎" },
  { href: "/todos", label: "To-do", icon: "▥", fullOnly: true },
  { href: "/alerts", label: "Alerts", icon: "◉", fullOnly: true },
  { href: "/orders", label: "Orders", icon: "▣" },
  { href: "/enquiries", label: "Enquiries", icon: "?" },
  { href: "/banners", label: "Banners", icon: "▭" },
  { href: "/analytics", label: "Analytics", icon: "◈", fullOnly: true },
  { href: "/campaigns", label: "Promotions", icon: "✦", fullOnly: true },
  { href: "/clearance", label: "Imperfect Sale", icon: "◐", fullOnly: true },
  { href: "/integrations", label: "WooCommerce", icon: "⇄", fullOnly: true },
  { href: "/billing", label: "Billing", icon: "$" },
  { href: "/store/setup", label: "My Store", icon: "⌂" },
];

const AUTH_PREFIXES = ["/login", "/register", "/forgot-password", "/reset-password"];

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function isAuthRoute(pathname: string) {
  return AUTH_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

type StoreRow = { storeId?: string; StoreId?: string };
type BillingStatus = {
  isEntitled?: boolean;
  IsEntitled?: boolean;
  plan?: string;
  Plan?: string;
  isBillingExempt?: boolean;
  IsBillingExempt?: boolean;
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [plan, setPlan] = useState<StorePlanKind>("None");

  useEffect(() => {
    if (isAuthRoute(pathname) || !getAccessToken()) {
      setPlan("None");
      return;
    }

    const cached = typeof window !== "undefined" ? sessionStorage.getItem("ownerStorePlan") : null;
    if (cached) setPlan(normalizePlan(cached));

    void (async () => {
      try {
        const storesRes = await apiFetch("/api/stores");
        if (!storesRes.ok) return;
        const stores = (await storesRes.json()) as StoreRow[];
        for (const store of stores) {
          const id = store.storeId ?? store.StoreId ?? "";
          if (!id) continue;
          const statusRes = await apiFetch(`/api/billing/status?storeId=${encodeURIComponent(id)}`);
          if (!statusRes.ok) continue;
          const status = (await statusRes.json()) as BillingStatus;
          const entitled = status.isEntitled ?? status.IsEntitled ?? false;
          const exempt = status.isBillingExempt ?? status.IsBillingExempt ?? false;
          if (!entitled && !exempt) continue;
          const next = exempt ? "FullManager" : normalizePlan(status.plan ?? status.Plan);
          setPlan(next);
          sessionStorage.setItem("ownerStorePlan", next);
          sessionStorage.setItem("ownerBillingStoreId", id);
          return;
        }
        setPlan("None");
      } catch {
        /* ignore */
      }
    })();
  }, [pathname]);

  useEffect(() => {
    const onAuth = () => {
      if (!getAccessToken()) setPlan("None");
    };
    window.addEventListener(AUTH_CHANGED_EVENT, onAuth);
    return () => window.removeEventListener(AUTH_CHANGED_EVENT, onAuth);
  }, []);

  if (isAuthRoute(pathname)) {
    return (
      <div className="auth-app-shell">
        <div className="ambient-bg" aria-hidden>
          <div className="orb orb-1" />
          <div className="orb orb-2" />
          <div className="orb orb-3" />
          <div className="noise-overlay" />
        </div>
        <main className="auth-main page-enter">{children}</main>
      </div>
    );
  }

  const hideFullOnly = plan === "Presence";
  const navItems = NAV_MAIN.filter((item) => !(hideFullOnly && item.fullOnly));

  return (
    <div className="app-shell">
      <SubscriptionGate />
      <div className="ambient-bg" aria-hidden>
        <div className="orb orb-1" />
        <div className="orb orb-2" />
        <div className="orb orb-3" />
        <div className="noise-overlay" />
      </div>

      <aside className="sidebar">
        <div className="sidebar-inner">
          <div className="brand-block brand-block-wide">
            <StoreLogo />
          </div>
          <nav className="nav-main">
            <span className="nav-section-label">Workspace</span>
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={`nav-link${isActive(pathname, item.href) ? " active" : ""}`}
              >
                <span className="nav-icon" aria-hidden>
                  {item.icon}
                </span>
                <span>{item.label}</span>
                {isActive(pathname, item.href) ? <span className="nav-active-glow" aria-hidden /> : null}
              </Link>
            ))}
            {hideFullOnly ? (
              <Link href="/billing" className="nav-link">
                <span className="nav-icon" aria-hidden>
                  ↑
                </span>
                <span>Upgrade</span>
              </Link>
            ) : null}
          </nav>
        </div>
      </aside>

      <div className="main-column">
        <header className="topbar">
          <AccountMenu />
        </header>
        <main className="main">
          <div className="main-inner page-enter">{children}</div>
        </main>
      </div>
    </div>
  );
}
