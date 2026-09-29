"use client";

import Link from "next/link";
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

function pick(obj: ProfileLogo | null, camel: string, pascal: string): string | null {
  if (!obj) return null;
  const v = (obj as Record<string, unknown>)[camel] ?? (obj as Record<string, unknown>)[pascal];
  return typeof v === "string" && v.trim() ? v.trim() : null;
}

/**
 * Sidebar brand: owner's store logo when set, otherwise upload prompt (no NoWasteMart mark).
 */
export function StoreLogo() {
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [storeName, setStoreName] = useState<string | null>(null);
  const [hasStore, setHasStore] = useState(false);
  const [signedIn, setSignedIn] = useState(false);

  const refresh = useCallback(async () => {
    if (!getAccessToken()) {
      setSignedIn(false);
      setLogoUrl(null);
      setStoreName(null);
      setHasStore(false);
      return;
    }

    setSignedIn(true);
    const res = await apiFetch("/api/profile");
    if (!res.ok) return;
    const profile = (await res.json()) as ProfileLogo;
    setLogoUrl(pick(profile, "storeLogoUrl", "StoreLogoUrl"));
    setStoreName(pick(profile, "storeName", "StoreName"));
    setHasStore(!!pick(profile, "storeId", "StoreId"));
  }, []);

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

  if (!signedIn) {
    return (
      <div className="store-logo-block">
        <p className="store-logo-title">Manager</p>
        <p className="store-logo-hint muted">Sign in to continue</p>
      </div>
    );
  }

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