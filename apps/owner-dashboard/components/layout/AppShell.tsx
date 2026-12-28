"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type ComponentType } from "react";
import { usePathname, useRouter } from "next/navigation";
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
  FileText,
  Globe,
  Settings,
  ChevronRight,
  ChevronDown,
} from "lucide-react";
import { SubscriptionGate } from "../billing/SubscriptionGate";
import { AccountMenu } from "./AccountMenu";
import { StoreLogo } from "./StoreLogo";
import { NewOrderSoundWatcher } from "../orders/NewOrderSoundWatcher";
import { PageSkeleton } from "../ui/Skeleton";
import {
  normalizePlan,
  type StorePlanKind,
} from "../../lib/billing/plans";
import { apiFetch, getAccessToken, AUTH_CHANGED_EVENT } from "../../lib/api";
import { isHiddenManagerPath } from "../../lib/hiddenManagerFeatures";
import { useNavCounts, type NavCountKey } from "../../lib/navCounts";

type NavIcon = ComponentType<LucideProps>;

type NavItem = {
  href: string;
  label: string;
  icon: NavIcon;
  fullOnly?: boolean;
  countKey?: NavCountKey;
};

type NavEntry =
  | ({ kind: "link" } & NavItem)
  | {
      kind: "group";
      id: string;
      label: string;
      icon: NavIcon;
      items: NavItem[];
    };

const NAV_ENTRIES: NavEntry[] = [
  { kind: "link", href: "/", label: "Overview", icon: LayoutDashboard },
  { kind: "link", href: "/analytics", label: "Analytics", icon: BarChart3, fullOnly: true },
  {
    kind: "group",
    id: "orders",
    label: "Orders",
    icon: ShoppingBag,
    items: [
      { href: "/orders", label: "Orders received", icon: ShoppingBag, countKey: "orders" },
      { href: "/returns", label: "Returns", icon: RotateCcw },
      { href: "/store-credits", label: "Store credits", icon: CreditCard },
    ],
  },
  { kind: "link", href: "/invoice-scanning", label: "Invoice scanning", icon: FileText },
  { kind: "link", href: "/campaigns", label: "Promotions", icon: Megaphone, fullOnly: true },
  {
    kind: "group",
    id: "online-store",
    label: "Online store",
    icon: Globe,
    items: [
      { href: "/banners", label: "Banners", icon: Image },
      { href: "/deals", label: "Deals", icon: Percent },
      { href: "/clearance", label: "Imperfect Sale", icon: Tag, fullOnly: true },
      { href: "/enquiries", label: "Inquiries", icon: MessageSquare, countKey: "enquiries" },
    ],
  },
  {
    kind: "group",
    id: "store-operations",
    label: "Store operations",
    icon: Boxes,
    items: [
      { href: "/products", label: "Products", icon: Package },
      { href: "/inventory", label: "Inventory", icon: Boxes },
      { href: "/todos", label: "To-do", icon: CheckSquare, fullOnly: true },
      { href: "/alerts", label: "Alerts", icon: Bell, fullOnly: true, countKey: "alerts" },
    ],
  },
  { kind: "link", href: "/restock-planning", label: "Restocking plan", icon: ClipboardList, fullOnly: true },
  {
    kind: "group",
    id: "store-settings",
    label: "Store settings",
    icon: Settings,
    items: [
      { href: "/store/setup", label: "My Store", icon: Store },
      { href: "/payouts", label: "Payouts", icon: Banknote },
      { href: "/integrations", label: "WooCommerce", icon: Plug, fullOnly: true },
      { href: "/billing", label: "Billing", icon: CreditCard },
    ],
  },
];

const BADGE_LABELS: Record<NavCountKey, string> = {
  orders: "open orders",
  enquiries: "open inquiries",
  alerts: "unread stock alerts",
};

const AUTH_PREFIXES = ["/login", "/register", "/forgot-password", "/reset-password"];
const NAV_EXPANDED_KEY = "nowastemart:manager-nav-expanded-v2";

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function isAuthRoute(pathname: string) {
  return AUTH_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

function NavBadge({ count, label }: { count: number | undefined; label: string }) {
  if (!count || count <= 0) return null;
  return (
    <span className="nav-badge" aria-label={`${count} ${label}`}>
      {count > 99 ? "99+" : count}
    </span>
  );
}

function loadExpandedGroups(): Record<string, boolean> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(NAV_EXPANDED_KEY);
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
  const router = useRouter();
  const [plan, setPlan] = useState<StorePlanKind>("None");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [navOpen, setNavOpen] = useState(false);
  const [auth, setAuth] = useState<"unknown" | "in" | "out">("unknown");
  const navCounts = useNavCounts();
  const authRoute = isAuthRoute(pathname);

  useEffect(() => {
    setExpanded(loadExpandedGroups());
    const syncAuth = () => setAuth(getAccessToken() ? "in" : "out");
    syncAuth();
    window.addEventListener(AUTH_CHANGED_EVENT, syncAuth);
    return () => window.removeEventListener(AUTH_CHANGED_EVENT, syncAuth);
  }, []);

  useEffect(() => {
    if (auth === "out" && !authRoute) router.replace("/login");
  }, [auth, authRoute, router]);

  useEffect(() => {
    if (isHiddenManagerPath(pathname)) router.replace("/");
  }, [pathname, router]);

  useEffect(() => {
    setNavOpen(false);
    const activeGroup = NAV_ENTRIES.find(
      (entry) => entry.kind === "group" && entry.items.some((item) => isActive(pathname, item.href))
    );
    if (activeGroup && activeGroup.kind === "group") {
      setExpanded((prev) => (prev[activeGroup.id] ? prev : { ...prev, [activeGroup.id]: true }));
    }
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

  const entries = useMemo(() => {
    const out: NavEntry[] = [];
    for (const entry of NAV_ENTRIES) {
      if (entry.kind === "link") {
        if (!(hideFullOnly && entry.fullOnly) && !isHiddenManagerPath(entry.href)) out.push(entry);
      } else {
        const items = entry.items.filter(
          (item) => !(hideFullOnly && item.fullOnly) && !isHiddenManagerPath(item.href)
        );
        if (items.length > 0) out.push({ ...entry, items });
      }
    }
    return out;
  }, [hideFullOnly]);

  function toggleGroup(id: string) {
    setExpanded((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      try {
        localStorage.setItem(NAV_EXPANDED_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }

  if (authRoute) {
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
        {entries.map((entry) => {
          if (entry.kind === "link") {
            const Icon = entry.icon;
            return (
              <Link
                key={entry.href}
                href={entry.href}
                className={`nav-link nav-link-text nav-link-top${isActive(pathname, entry.href) ? " active" : ""}`}
                onClick={() => setNavOpen(false)}
              >
                <Icon className="nav-icon" aria-hidden size={16} strokeWidth={1.75} />
                <span>{entry.label}</span>
              </Link>
            );
          }

          const GroupIcon = entry.icon;
          const isExpanded = Boolean(expanded[entry.id]);
          const hasActive = entry.items.some((item) => isActive(pathname, item.href));
          const groupCount = entry.items.reduce(
            (sum, item) => sum + (item.countKey ? (navCounts[item.countKey] ?? 0) : 0),
            0
          );
          return (
            <div key={entry.id} className="nav-group">
              <button
                type="button"
                className={`nav-group-toggle nav-group-toggle-row${hasActive ? " has-active" : ""}`}
                aria-expanded={isExpanded}
                onClick={() => toggleGroup(entry.id)}
              >
                <span className="nav-group-title">
                  <GroupIcon className="nav-icon" aria-hidden size={16} strokeWidth={1.75} />
                  <span>{entry.label}</span>
                </span>
                {!isExpanded ? <NavBadge count={groupCount} label="items need attention" /> : null}
                <span className="nav-group-chevron" aria-hidden>
                  {isExpanded ? <ChevronDown size={14} strokeWidth={2} /> : <ChevronRight size={14} strokeWidth={2} />}
                </span>
              </button>
              {isExpanded ? (
                <div className="nav-group-items nav-group-items-nested">
                  {entry.items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        className={`nav-link nav-link-text nav-link-child${isActive(pathname, item.href) ? " active" : ""}`}
                        onClick={() => setNavOpen(false)}
                      >
                        <Icon className="nav-icon" aria-hidden size={15} strokeWidth={1.75} />
                        <span>{item.label}</span>
                        {item.countKey ? (
                          <NavBadge count={navCounts[item.countKey]} label={BADGE_LABELS[item.countKey]} />
                        ) : null}
                      </Link>
                    );
                  })}
                </div>
              ) : null}
            </div>
          );
        })}
        {hideFullOnly ? (
          <Link href="/billing" className="nav-link nav-link-text nav-link-top" onClick={() => setNavOpen(false)}>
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
            {!navOpen ? (
              <NavBadge
                count={entries.reduce(
                  (sum, entry) =>
                    sum +
                    (entry.kind === "link"
                      ? 0
                      : entry.items.reduce((s, item) => s + (item.countKey ? (navCounts[item.countKey] ?? 0) : 0), 0)),
                  0
                )}
                label="items need attention"
              />
            ) : null}
          </button>
          <AccountMenu />
        </header>
        <main className="main">
          <div className="main-inner">
            {auth === "in" && !isHiddenManagerPath(pathname) ? children : <PageSkeleton />}
          </div>
        </main>
      </div>
    </div>
  );
}
