"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { AUTH_CHANGED_EVENT, apiFetch, getAccessToken } from "../../lib/api";

type ProfileLogo = {
  storeName?: string | null;
  StoreName?: string | null;
  storeLogoUrl?: string | null;
  StoreLogoUrl?: string | null;
  storeId?: string | null;
  StoreId?: string | null;
};

type Brand = { logoUrl: string | null; storeName: string | null; hasStore: boolean };

const BRAND_CACHE_KEY = "ownerStoreBrand";
const UNKNOWN_BRAND: Brand = { logoUrl: null, storeName: null, hasStore: true };

function pick(obj: ProfileLogo | null, camel: string, pascal: string): string | null {
  if (!obj) return null;
  const v = (obj as Record<string, unknown>)[camel] ?? (obj as Record<string, unknown>)[pascal];
  return typeof v === "string" && v.trim() ? v.trim() : null;
}

function readCachedBrand(): Brand | null {
  try {
    const raw = sessionStorage.getItem(BRAND_CACHE_KEY);
    return raw ? (JSON.parse(raw) as Brand) : null;
  } catch {
    return null;
  }
}

/**
 * Sidebar brand: owner's store logo when set, otherwise upload prompt (no NoWasteMart mark).
 */
export function StoreLogo() {
  const pathname = usePathname();
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [brand, setBrand] = useState<Brand | null>(null);

  const refresh = useCallback(async () => {
    if (!getAccessToken()) {
      setSignedIn(false);
      setBrand(null);
      sessionStorage.removeItem(BRAND_CACHE_KEY);
      return;
    }

    setSignedIn(true);
    setBrand((prev) => prev ?? readCachedBrand());
    const res = await apiFetch("/api/profile").catch(() => null);
    if (!res?.ok) {
      setBrand((prev) => prev ?? UNKNOWN_BRAND);
      return;
    }
    const profile = (await res.json()) as ProfileLogo;
    const next: Brand = {
      logoUrl: pick(profile, "storeLogoUrl", "StoreLogoUrl"),
      storeName: pick(profile, "storeName", "StoreName"),
      hasStore: !!pick(profile, "storeId", "StoreId"),
    };
    setBrand(next);
    sessionStorage.setItem(BRAND_CACHE_KEY, JSON.stringify(next));
  }, []);

  useEffect(() => {
    if (brand === UNKNOWN_BRAND) void refresh();
  }, [pathname]);

  useEffect(() => {
    void refresh();
    function onAuth() {
      void refresh();
    }
    window.addEventListener(AUTH_CHANGED_EVENT, onAuth);
    window.addEventListener("owner-store-logo-changed", onAuth);
    return () => {
      window.removeEventListener(AUTH_CHANGED_EVENT, onAuth);
      window.removeEventListener("owner-store-logo-changed", onAuth);
    };
  }, [refresh]);

  if (signedIn === false || brand === UNKNOWN_BRAND) {
    return (
      <div className="store-logo-block">
        <p className="store-logo-title">Manager</p>
        {signedIn === false ? <p className="store-logo-hint muted">Sign in to continue</p> : null}
      </div>
    );
  }

  if (signedIn === null || brand === null) {
    return (
      <div className="store-logo-block" aria-hidden>
        <span className="skeleton-bar" style={{ width: 96, height: 64, borderRadius: 8 }} />
        <span className="skeleton-bar" style={{ width: 80 }} />
      </div>
    );
  }

  const { logoUrl, storeName, hasStore } = brand;

  if (logoUrl) {
    return (
      <Link href="/profile" className="store-logo-block store-logo-link" title="Change logo in Profile">
        <img src={logoUrl} alt={storeName ? `${storeName} logo` : "Store logo"} className="store-logo-img" />
        {storeName ? <span className="store-logo-name">{storeName}</span> : null}
      </Link>
    );
  }

  return (
    <Link href={hasStore ? "/profile#store-logo" : "/store/setup"} className="store-logo-block store-logo-upload">
      <span className="store-logo-upload-mark" aria-hidden>
        +
      </span>
      <span className="store-logo-title">{hasStore ? "Upload your logo" : "Set up your store"}</span>
      <span className="store-logo-hint muted">
        {hasStore ? "Shown here in your sidebar" : "Then add a logo on Profile"}
      </span>
    </Link>
  );
}
