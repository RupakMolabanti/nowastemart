"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { SubscriptionGate } from "../billing/SubscriptionGate";
import { AccountMenu } from "./AccountMenu";
import { StoreLogo } from "./StoreLogo";

const NAV_MAIN = [
  { href: "/", label: "Overview", icon: "◆" },
  { href: "/products", label: "Products", icon: "▦" },
  { href: "/restock-planning", label: "Order plan", icon: "▤" },
  { href: "/inventory", label: "Inventory", icon: "◎" },
  { href: "/todos", label: "To-do", icon: "▥" },
  { href: "/alerts", label: "Alerts", icon: "◉" },
  { href: "/orders", label: "Orders", icon: "▣" },
  { href: "/enquiries", label: "Enquiries", icon: "?" },
  { href: "/analytics", label: "Analytics", icon: "◈" },
  { href: "/campaigns", label: "Promotions", icon: "✦" },
  { href: "/clearance", label: "Imperfect Sale", icon: "◐" },
  { href: "/integrations", label: "WooCommerce", icon: "⇄" },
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

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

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
            {NAV_MAIN.map((item) => (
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
