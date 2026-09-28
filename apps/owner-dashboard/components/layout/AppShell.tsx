"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type ComponentType } from "react";
import { usePathname } from "next/navigation";
import type { LucideProps } from "lucide-react";
import {
  LayoutDashboard,
  ShoppingBag,
  Bell,
  CheckSquare,
  Package,
  Boxes,
  ClipboardList,
  Image,
  Megaphone,
  Tag,
  Percent,
  MessageSquare,
  BarChart3,
  Store,
  Plug,
  CreditCard,
  Banknote,
  ArrowUpRight,
  RotateCcw,
} from "lucide-react";
import { SubscriptionGate } from "../billing/SubscriptionGate";
import { AccountMenu } from "./AccountMenu";
import { StoreLogo } from "./StoreLogo";
import { NewOrderSoundWatcher } from "../orders/NewOrderSoundWatcher";
import {
  normalizePlan,
  type StorePlanKind,
} from "../../lib/billing/plans";
import { apiFetch, getAccessToken, AUTH_CHANGED_EVENT } from "../../lib/api";

type NavIcon = ComponentType<LucideProps>;

type NavItem = {
  href: string;
  label: string;
  icon: NavIcon;
  fullOnly?: boolean;
};

type NavGroup = {
  id: string;
  label: string;
  items: NavItem[];
};

const NAV_GROUPS: NavGroup[] = [
  {
    id: "today",
    label: "Today",
    items: [
      { href: "/", label: "Overview", icon: LayoutDashboard },
      { href: "/orders", label: "Orders", icon: ShoppingBag },
      { href: "/returns", label: "Returns", icon: RotateCcw },
      { href: "/store-credits", label: "Store credits", icon: CreditCard },
      { href: "/alerts", label: "Alerts", icon: Bell, fullOnly: true },
      { href: "/todos", label: "To-do", icon: CheckSquare, fullOnly: true },
    ],
  },
  {
    id: "catalog",
    label: "Catalog",
    items: [
      { href: "/products", label: "Products", icon: Package },
      { href: "/inventory", label: "Inventory", icon: Boxes },
      { href: "/restock-planning", label: "Order plan", icon: ClipboardList, fullOnly: true },
    ],
  },
  {
    id: "sell",
    label: "Sell",
    items: [
      { href: "/banners", label: "Banners", icon: Image },
      { href: "/deals", label: "Deals", icon: Percent },
      { href: "/campaigns", label: "Promotions", icon: Megaphone, fullOnly: true },
      { href: "/clearance", label: "Imperfect Sale", icon: Tag, fullOnly: true },
      { href: "/enquiries", label: "Inquiries", icon: MessageSquare },
    ],
  },
  {
    id: "insights",
    label: "Insights",
    items: [{ href: "/analytics", label: "Analytics", icon: BarChart3, fullOnly: true }],
  },
  {
    id: "store",
    label: "Store",
    items: [
      { href: "/store/setup", label: "My Store", icon: Store },
      { href: "/payouts", label: "Payouts", icon: Banknote },
      { href: "/integrations", label: "WooCommerce", icon: Plug, fullOnly: true },
      { href: "/billing", label: "Billing", icon: CreditCard },
    ],
  },
];

const AUTH_PREFIXES = ["/login", "/register", "/forgot-password", "/reset-password"];
const NAV_COLLAPSE_KEY = "nowastemart:manager-nav-collapsed";

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function isAuthRoute(pathname: string) {
  return AUTH_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

function loadCollapsedGroups(): Record<string, boolean> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(NAV_COLLAPSE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, boolean>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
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
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [navOpen, setNavOpen] = useState(false);

  useEffect(() => {
    setCollapsed(loadCollapsedGroups());
  }, []);

  useEffect(() => {
    setNavOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!navOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setNavOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navOpen]);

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
          const next = normalizePlan(status.plan ?? status.Plan);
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

  const hideFullOnly = plan === "Presence";

  const groups = useMemo(
    () =>
      NAV_GROUPS.map((group) => ({
        ...group,
        items: group.items.filter((item) => !(hideFullOnly && item.fullOnly)),
      })).filter((group) => group.items.length > 0),
    [hideFullOnly]
  );

  function toggleGroup(id: string) {
    setCollapsed((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      try {
        localStorage.setItem(NAV_COLLAPSE_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }

  if (isAuthRoute(pathname)) {
    return (
      <div className="auth-app-shell">
        <main className="auth-main">{children}</main>
      </div>
    );
  }

  const navContent = (
    <>
      <div className="brand-block brand-block-wide">
        <StoreLogo />
      </div>
      <nav className="nav-main" aria-label="Manager">
        {groups.map((group) => {
          const isCollapsed = Boolean(collapsed[group.id]);
          const hasActive = group.items.some((item) => isActive(pathname, item.href));
          return (
            <div key={group.id} className="nav-group">
              <button
                type="button"
                className={`nav-group-toggle${hasActive ? " has-active" : ""}`}
                aria-expanded={!isCollapsed}
                onClick={() => toggleGroup(group.id)}
              >
                <span>{group.label}</span>
                <span className="nav-group-chevron" aria-hidden>
                  {isCollapsed ? "+" : "−"}
                </span>
              </button>
              {!isCollapsed ? (
                <div className="nav-group-items">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        className={`nav-link nav-link-text${isActive(pathname, item.href) ? " active" : ""}`}
                        onClick={() => setNavOpen(false)}
                      >
                        <Icon className="nav-icon" aria-hidden size={16} strokeWidth={1.75} />
                        <span>{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
              ) : null}
            </div>
          );
        })}
        {hideFullOnly ? (
          <Link href="/billing" className="nav-link nav-link-text" onClick={() => setNavOpen(false)}>
            <ArrowUpRight className="nav-icon" aria-hidden size={16} strokeWidth={1.75} />
            <span>Upgrade</span>
          </Link>
        ) : null}
      </nav>
    </>
  );

  return (
    <div className={`app-shell app-shell-ops${navOpen ? " nav-open" : ""}`}>
      <SubscriptionGate />
      <NewOrderSoundWatcher />

      {navOpen ? (
        <button type="button" className="nav-backdrop" aria-label="Close menu" onClick={() => setNavOpen(false)} />
      ) : null}

      <aside className="sidebar" id="manager-sidebar">
        <div className="sidebar-inner">{navContent}</div>
      </aside>

      <div className="main-column">
        <header className="topbar">
          <button
            type="button"
            className="nav-toggle"
            aria-expanded={navOpen}
            aria-controls="manager-sidebar"
            onClick={() => setNavOpen((v) => !v)}
          >
            {navOpen ? "Close" : "Menu"}
          </button>
          <AccountMenu />
        </header>
        <main className="main">
          <div className="main-inner">{children}</div>
        </main>
      </div>
    </div>
  );
}
